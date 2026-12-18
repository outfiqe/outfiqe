import { isPast } from "date-fns/isPast";

import { BrandPermission } from "#constants/enums/brand-permission.enum.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { BASIS_POINTS_PER_PERCENT } from "#constants/money.constants.js";
import { prisma } from "#db/prisma.js";
import { BrandActivityAction, DiscountType } from "#generated/prisma/enums.js";
import { requireBrandAccess } from "#lib/brand-guard.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { BRAND_ACTIVITY_TARGET_TYPE } from "#modules/brand-activity/brand-activity.constants.js";
import { brandActivityRepository } from "#modules/brand-activity/brand-activity.repository.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";
import { diffTrackedFields, hasChanges } from "#modules/brand-activity/brand-activity.utils.js";
import { MAX_BRAND_DISCOUNT_BASIS_POINTS } from "#modules/discounts/discount.constants.js";
import type { ActiveBrandDiscount } from "#modules/discounts/discount.types.js";
import {
  isBrandDiscountWithinCeiling,
  resolveBrandFundedUnitPrice,
} from "#modules/discounts/discount.utils.js";
import type { DbClient } from "#types/db.types.js";

import { DISCOUNT_ACTIVITY_FIELDS } from "../product.constants.js";
import { requireOwnedProduct } from "../product.guards.js";
import { announceSteepPriceDrop } from "../product.price-alert.js";
import type { SetProductDiscountBody, UpdateProductDiscountBody } from "../product.schemas.js";
import type { ProductDiscountRecord, ProductDiscountView } from "../product.types.js";
import { NO_DISCOUNT_ACTIVITY_STATE, toDiscountView } from "../product.utils.js";
import { productDiscountRepository } from "./discount.repository.js";

const DISCOUNT_CEILING_PERCENT = MAX_BRAND_DISCOUNT_BASIS_POINTS / BASIS_POINTS_PER_PERCENT;
const DISCOUNT_EXCEEDS_CEILING_MESSAGE = `A brand discount can't be worth more than ${DISCOUNT_CEILING_PERCENT}% of the product's price.`;

type ActiveDiscountRecord = NonNullable<
  Awaited<ReturnType<typeof productDiscountRepository.findActiveDiscount>>
>;

const recordDiscountActivity = async (
  client: DbClient,
  {
    brandId,
    actor,
    productId,
    action,
    before,
    after,
  }: {
    brandId: string;
    actor: BrandActor;
    productId: string;
    action: BrandActivityAction;
    before: ActiveDiscountRecord | null;
    after: ProductDiscountRecord | null;
  },
): Promise<void> => {
  const changes = diffTrackedFields(
    before ?? NO_DISCOUNT_ACTIVITY_STATE,
    after ?? NO_DISCOUNT_ACTIVITY_STATE,
    DISCOUNT_ACTIVITY_FIELDS,
  );
  if (!hasChanges(changes)) return;
  await brandActivityRepository.insert(client, {
    brandId,
    actor,
    action,
    target: { type: BRAND_ACTIVITY_TARGET_TYPE.PRODUCT, id: productId },
    changes,
  });
};

const resolveNextDiscountAmounts = (
  input: UpdateProductDiscountBody,
  existing: ActiveDiscountRecord,
): ActiveBrandDiscount => {
  const discountTypeChanged =
    input.discountType !== undefined && input.discountType !== existing.discountType;
  const discountType = input.discountType ?? existing.discountType;

  const percentBasisPoints = discountTypeChanged
    ? discountType === DiscountType.PERCENT
      ? (input.percentBasisPoints ?? null)
      : null
    : (input.percentBasisPoints ?? existing.percentBasisPoints);

  const fixedAmount = discountTypeChanged
    ? discountType === DiscountType.FIXED
      ? (input.fixedAmount ?? null)
      : null
    : (input.fixedAmount ?? existing.fixedAmount);

  return { discountType, percentBasisPoints, fixedAmount };
};

const assertDiscountAmountPresent = ({
  discountType,
  percentBasisPoints,
  fixedAmount,
}: ActiveBrandDiscount): void => {
  if (discountType === DiscountType.PERCENT && percentBasisPoints === null) {
    throw new AppError(
      "DISCOUNT_AMOUNT_REQUIRED",
      "Switching to a percent discount needs percentBasisPoints.",
      HTTP_STATUS.BAD_REQUEST,
    );
  }
  if (discountType === DiscountType.FIXED && fixedAmount === null) {
    throw new AppError(
      "DISCOUNT_AMOUNT_REQUIRED",
      "Switching to a fixed discount needs fixedAmount.",
      HTTP_STATUS.BAD_REQUEST,
    );
  }
};

export const productDiscountService = {
  async setDiscount(
    actor: BrandActor,
    productId: string,
    input: SetProductDiscountBody,
  ): Promise<ProductDiscountView> {
    const brandId = await requireBrandAccess(actor, BrandPermission.PRICES_MANAGE);
    const product = await requireOwnedProduct(productId, brandId);

    const discount: ActiveBrandDiscount = {
      discountType: input.discountType,
      percentBasisPoints: input.percentBasisPoints ?? null,
      fixedAmount: input.fixedAmount ?? null,
    };
    if (!isBrandDiscountWithinCeiling(product.price, discount)) {
      throw new AppError(
        "DISCOUNT_EXCEEDS_CEILING",
        DISCOUNT_EXCEEDS_CEILING_MESSAGE,
        HTTP_STATUS.BAD_REQUEST,
      );
    }

    const created = await prisma.$transaction(async (tx) => {
      const replaced = await productDiscountRepository.findActiveDiscount(productId, tx);
      const createdDiscount = await productDiscountRepository.createDiscount(tx, productId, {
        discountType: input.discountType,
        percentBasisPoints: discount.percentBasisPoints,
        fixedAmount: discount.fixedAmount,
        startsAt: input.startsAt,
        endsAt: input.endsAt ?? null,
        createdById: actor.userId,
      });
      await recordDiscountActivity(tx, {
        brandId,
        actor,
        productId,
        action: BrandActivityAction.DISCOUNT_SET,
        before: replaced,
        after: createdDiscount,
      });
      return createdDiscount;
    });

    await announceSteepPriceDrop({
      brandId,
      actorUserId: actor.userId,
      productId,
      productName: product.name,
      priceBefore: product.price,
      priceAfter: resolveBrandFundedUnitPrice(product.price, discount),
    });
    return toDiscountView(created);
  },

  async updateDiscount(
    actor: BrandActor,
    productId: string,
    input: UpdateProductDiscountBody,
  ): Promise<ProductDiscountView> {
    const brandId = await requireBrandAccess(actor, BrandPermission.PRICES_MANAGE);
    const product = await requireOwnedProduct(productId, brandId);

    const existing = await productDiscountRepository.findActiveDiscount(productId);
    if (!existing) {
      throw new AppError(
        "DISCOUNT_NOT_FOUND",
        "This product has no active discount to edit.",
        HTTP_STATUS.NOT_FOUND,
      );
    }

    const nextDiscount = resolveNextDiscountAmounts(input, existing);
    assertDiscountAmountPresent(nextDiscount);

    const nextStartsAt = input.startsAt ?? existing.startsAt;
    const nextEndsAt = input.endsAt !== undefined ? input.endsAt : existing.endsAt;
    if (nextEndsAt && nextEndsAt <= nextStartsAt) {
      throw new AppError(
        "INVALID_DISCOUNT_WINDOW",
        "The end date must be after the start date.",
        HTTP_STATUS.BAD_REQUEST,
      );
    }
    if (input.endsAt && isPast(input.endsAt)) {
      throw new AppError(
        "INVALID_DISCOUNT_WINDOW",
        "The end date can't be in the past.",
        HTTP_STATUS.BAD_REQUEST,
      );
    }

    if (!isBrandDiscountWithinCeiling(product.price, nextDiscount)) {
      throw new AppError(
        "DISCOUNT_EXCEEDS_CEILING",
        DISCOUNT_EXCEEDS_CEILING_MESSAGE,
        HTTP_STATUS.BAD_REQUEST,
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const updatedDiscount = await productDiscountRepository.updateDiscount(tx, existing.id, {
        ...nextDiscount,
        startsAt: nextStartsAt,
        endsAt: nextEndsAt,
      });
      await recordDiscountActivity(tx, {
        brandId,
        actor,
        productId,
        action: BrandActivityAction.DISCOUNT_UPDATED,
        before: existing,
        after: updatedDiscount,
      });
      return updatedDiscount;
    });

    await announceSteepPriceDrop({
      brandId,
      actorUserId: actor.userId,
      productId,
      productName: product.name,
      priceBefore: product.price,
      priceAfter: resolveBrandFundedUnitPrice(product.price, nextDiscount),
    });
    return toDiscountView(updated);
  },

  async removeDiscount(actor: BrandActor, productId: string): Promise<void> {
    const brandId = await requireBrandAccess(actor, BrandPermission.PRICES_MANAGE);
    await requireOwnedProduct(productId, brandId);

    const existing = await productDiscountRepository.findActiveDiscount(productId);
    if (!existing) {
      throw new AppError(
        "DISCOUNT_NOT_FOUND",
        "This product has no active discount to remove.",
        HTTP_STATUS.NOT_FOUND,
      );
    }
    await prisma.$transaction(async (tx) => {
      await productDiscountRepository.deactivateDiscount(tx, existing.id);
      await recordDiscountActivity(tx, {
        brandId,
        actor,
        productId,
        action: BrandActivityAction.DISCOUNT_REMOVED,
        before: existing,
        after: null,
      });
    });
  },
};
