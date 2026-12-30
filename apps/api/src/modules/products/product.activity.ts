import type { ProductAudience } from "@outfiqe/utils";

import { BrandActivityAction } from "#generated/prisma/enums.js";
import { BRAND_ACTIVITY_TARGET_TYPE } from "#modules/brand-activity/brand-activity.constants.js";
import { brandActivityRepository } from "#modules/brand-activity/brand-activity.repository.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";
import {
  diffTrackedFields,
  hasChanges,
  toAddedField,
  toRemovedField,
} from "#modules/brand-activity/brand-activity.utils.js";
import type { DbClient } from "#types/db.types.js";

import { PRODUCT_UPDATE_ACTIVITY_FIELDS, SIZE_CHART_ACTIVITY_FIELDS } from "./product.constants.js";
import type { ProductActivitySource, ProductAudienceRow } from "./product.types.js";
import { toProductActivityState } from "./product.utils.js";

type ProductActivityContext = {
  brandId: string;
  actor: BrandActor;
  productId: string;
};

type ProductChangeContext = ProductActivityContext & {
  before: ProductActivitySource;
  after: ProductActivitySource;
};

const productTarget = (productId: string) => ({
  type: BRAND_ACTIVITY_TARGET_TYPE.PRODUCT,
  id: productId,
});

export const recordProductCreated = (
  client: DbClient,
  {
    brandId,
    actor,
    productId,
    name,
    price,
  }: ProductActivityContext & { name: string; price: number },
): Promise<void> =>
  brandActivityRepository.insert(client, {
    brandId,
    actor,
    action: BrandActivityAction.PRODUCT_CREATED,
    target: productTarget(productId),
    changes: { name: toAddedField(name), price: toAddedField(price) },
  });

export const recordProductUpdated = async (
  client: DbClient,
  { brandId, actor, productId, before, after }: ProductChangeContext,
): Promise<void> => {
  const { price: priceChange, ...otherChanges } = diffTrackedFields(
    toProductActivityState(before),
    toProductActivityState(after),
    PRODUCT_UPDATE_ACTIVITY_FIELDS,
  );

  if (priceChange) {
    await brandActivityRepository.insert(client, {
      brandId,
      actor,
      action: BrandActivityAction.PRODUCT_PRICE_CHANGED,
      target: productTarget(productId),
      changes: { price: priceChange },
    });
  }
  if (hasChanges(otherChanges)) {
    await brandActivityRepository.insert(client, {
      brandId,
      actor,
      action: BrandActivityAction.PRODUCT_UPDATED,
      target: productTarget(productId),
      changes: otherChanges,
    });
  }
};

export const recordProductAudiencesChanged = (
  client: DbClient,
  {
    brandId,
    actor,
    audience,
    relabelledProducts,
  }: {
    brandId: string;
    actor: BrandActor;
    audience: ProductAudience;
    relabelledProducts: ProductAudienceRow[];
  },
): Promise<void> =>
  brandActivityRepository.insertMany(
    client,
    { brandId, actor },
    relabelledProducts.map((product) => ({
      action: BrandActivityAction.PRODUCT_UPDATED,
      target: productTarget(product.id),
      changes: { audience: { from: product.audience, to: audience } },
    })),
  );

export const recordProductDeleted = (
  client: DbClient,
  { brandId, actor, productId, name }: ProductActivityContext & { name: string },
): Promise<void> =>
  brandActivityRepository.insert(client, {
    brandId,
    actor,
    action: BrandActivityAction.PRODUCT_DELETED,
    target: productTarget(productId),
    changes: { name: toRemovedField(name) },
  });

export const recordSizeChartChanged = async (
  client: DbClient,
  { brandId, actor, productId, before, after }: ProductChangeContext,
): Promise<void> => {
  const changes = diffTrackedFields(
    toProductActivityState(before),
    toProductActivityState(after),
    SIZE_CHART_ACTIVITY_FIELDS,
  );
  if (!hasChanges(changes)) return;
  await brandActivityRepository.insert(client, {
    brandId,
    actor,
    action: BrandActivityAction.PRODUCT_SIZE_CHART_CHANGED,
    target: productTarget(productId),
    changes,
  });
};
