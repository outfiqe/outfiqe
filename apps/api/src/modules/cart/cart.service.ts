import { HTTP_STATUS } from "#constants/http.constants.js";
import { assertNotAddingOwnBrandProductsToBag } from "#lib/own-brand-work.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { couponService } from "#modules/coupons/coupon.service.js";
import type { CouponLine } from "#modules/coupons/coupon.types.js";
import { deliveryZoneService } from "#modules/delivery-zones/delivery-zone.service.js";
import { calculateDeliveryCharges } from "#modules/delivery-zones/delivery-zone.utils.js";
import {
  computeDiscountPercent,
  resolveBrandFundedUnitPrice,
  toActiveBrandDiscount,
} from "#modules/discounts/discount.utils.js";
import { locationService } from "#modules/locations/location.service.js";
import { productRepository } from "#modules/products/product.repository.js";

import { CART_LOW_STOCK_THRESHOLD } from "./cart.constants.js";
import { cartRepository } from "./cart.repository.js";
import type { AppliedCouponView, CartDelivery, CartItemView, CartView } from "./cart.types.js";
import { isCartRowSellable } from "./cart.utils.js";

const NO_STOCK = 0;

const findSizeIdsOwnedByTheirProducts = async (
  lines: { productId: string; sizeId: string }[],
): Promise<Set<string>> => {
  const sizeIdsByProductId = new Map<string, string[]>();
  for (const { productId, sizeId } of lines) {
    sizeIdsByProductId.set(productId, [...(sizeIdsByProductId.get(productId) ?? []), sizeId]);
  }
  const ownedSizeIdGroups = await Promise.all(
    [...sizeIdsByProductId].map(([productId, sizeIds]) =>
      productRepository.findSizeIdsForProduct(productId, sizeIds),
    ),
  );
  return new Set(ownedSizeIdGroups.flat());
};

const buildCartLines = async (
  cartId: string,
): Promise<{ items: CartItemView[]; couponLines: CouponLine[] }> => {
  const rows = await cartRepository.listItems(cartId);
  const productIds = [...new Set(rows.map((row) => row.productId))];
  const [stockBySizeId, activeDiscountsByProductId, eligibilityAttributesByProductId] =
    await Promise.all([
      productRepository.getStockBySizeIds(rows.map((row) => row.sizeId)),
      productRepository.findActiveDiscountsByProductIds(productIds, new Date()),
      productRepository.findEligibilityAttributesByIds(productIds),
    ]);

  const items: CartItemView[] = [];
  const couponLines: CouponLine[] = [];

  for (const row of rows) {
    const { id, productId, sizeId, qty, product, size } = row;
    const { name: productName, price: listUnitPrice, imageUrl, brand } = product;
    const isSellable = isCartRowSellable(row);
    const availableStock = isSellable ? (stockBySizeId.get(sizeId) ?? 0) : 0;
    const soldOut = availableStock === 0;
    const activeDiscount = activeDiscountsByProductId.get(productId);
    const unitPrice = resolveBrandFundedUnitPrice(
      listUnitPrice,
      toActiveBrandDiscount(activeDiscount),
    );

    items.push({
      id,
      productId,
      sizeId,
      productName,
      brandName: brand.name,
      imageUrl,
      sizeLabel: size.label,
      unitPrice,
      listUnitPrice,
      discountPercent: computeDiscountPercent(listUnitPrice, unitPrice),
      qty,
      availableStock,
      soldOut,
      unavailable: !isSellable,
      lowStock: availableStock > 0 && availableStock <= CART_LOW_STOCK_THRESHOLD,
    });

    if (soldOut) continue;
    const eligibilityAttributes = eligibilityAttributesByProductId.get(productId);
    if (!eligibilityAttributes) continue;
    couponLines.push({
      lineId: id,
      productId,
      brandId: eligibilityAttributes.brandId,
      productTypeId: eligibilityAttributes.productTypeId,
      categoryIds: eligibilityAttributes.categoryIds,
      eligibleAmount: unitPrice * qty,
      hasBrandDiscount: Boolean(activeDiscount),
    });
  }

  return { items, couponLines };
};

const previewCoupon = async (
  code: string,
  userId: string,
  couponLines: CouponLine[],
): Promise<AppliedCouponView | null> => {
  try {
    const { coupon, valuation } = await couponService.resolveForContext(code, {
      userId,
      paymentMethod: undefined,
      lines: couponLines,
      at: new Date(),
    });
    return {
      code: coupon.code,
      discountAmount: valuation.discountAmount,
      prepaidOnly: coupon.prepaidOnly,
    };
  } catch {
    return null;
  }
};

const buildCartView = async (
  cartId: string,
  delivery: CartDelivery,
  appliedCouponCode: string | null,
  userId: string,
): Promise<CartView> => {
  const { items, couponLines } = await buildCartLines(cartId);

  const subtotal = items.reduce(
    (sum, item) => (item.soldOut ? sum : sum + item.unitPrice * item.qty),
    0,
  );

  const appliedCoupon = appliedCouponCode
    ? await previewCoupon(appliedCouponCode, userId, couponLines)
    : null;
  const platformDiscountTotal = appliedCoupon?.discountAmount ?? 0;

  const feeValues = await deliveryZoneService.resolveFeeValuesForOptionalLocation(
    delivery.locationId,
  );
  const { deliveryFee } = calculateDeliveryCharges({
    feeValues,
    subtotal,
    paymentMethod: null,
    waivesDeliveryFeeOnEmptySubtotal: true,
  });

  return {
    items,
    itemCount: items.reduce((sum, item) => (item.soldOut ? sum : sum + item.qty), 0),
    subtotal,
    deliveryFee,
    platformDiscountTotal,
    total: subtotal - platformDiscountTotal + deliveryFee,
    city: delivery.city,
    locationId: delivery.locationId,
    appliedCoupon,
  };
};

export const cartService = {
  async getCart(userId: string): Promise<CartView> {
    const {
      id: cartId,
      city,
      locationId,
      appliedCouponCode,
    } = await cartRepository.getOrCreateCart(userId);
    return buildCartView(cartId, { city, locationId }, appliedCouponCode, userId);
  },

  async addItem(userId: string, productId: string, sizeId: string, qty: number): Promise<CartView> {
    await assertNotAddingOwnBrandProductsToBag(userId, [productId]);
    const ownedSizeIds = await productRepository.findSizeIdsForProduct(productId, [sizeId]);
    if (ownedSizeIds.length === 0) {
      throw new AppError(
        "NOT_FOUND",
        "This size isn't available for this product.",
        HTTP_STATUS.NOT_FOUND,
      );
    }
    const {
      id: cartId,
      city,
      locationId,
      appliedCouponCode,
    } = await cartRepository.getOrCreateCart(userId);
    const [existing, stockBySizeId] = await Promise.all([
      cartRepository.findItemBySizeId(cartId, sizeId),
      productRepository.getStockBySizeIds([sizeId]),
    ]);

    const availableStock = stockBySizeId.get(sizeId) ?? 0;
    const clampedQty = Math.min((existing?.qty ?? 0) + qty, availableStock);

    if (clampedQty <= 0) {
      if (existing) await cartRepository.removeItem(cartId, existing.id);
    } else {
      await cartRepository.upsertItem(cartId, productId, sizeId, clampedQty);
    }

    return buildCartView(cartId, { city, locationId }, appliedCouponCode, userId);
  },

  async addItems(
    userId: string,
    lines: { productId: string; sizeId: string; qty: number }[],
  ): Promise<CartView> {
    await assertNotAddingOwnBrandProductsToBag(
      userId,
      lines.map(({ productId }) => productId),
    );
    const {
      id: cartId,
      city,
      locationId,
      appliedCouponCode,
    } = await cartRepository.getOrCreateCart(userId);
    const ownedSizeIds = await findSizeIdsOwnedByTheirProducts(lines);
    const ownedLines = lines.filter(({ sizeId }) => ownedSizeIds.has(sizeId));
    const sizeIds = ownedLines.map(({ sizeId }) => sizeId);
    const [existingItems, stockBySizeId] = await Promise.all([
      cartRepository.findItemsBySizeIds(cartId, sizeIds),
      productRepository.getStockBySizeIds(sizeIds),
    ]);
    const existingQtyBySizeId = new Map(existingItems.map(({ sizeId, qty }) => [sizeId, qty]));

    for (const { productId, sizeId, qty } of ownedLines) {
      const availableStock = stockBySizeId.get(sizeId) ?? NO_STOCK;
      const clampedQty = Math.min(
        (existingQtyBySizeId.get(sizeId) ?? NO_STOCK) + qty,
        availableStock,
      );
      if (clampedQty > NO_STOCK) {
        await cartRepository.upsertItem(cartId, productId, sizeId, clampedQty);
      }
    }

    return buildCartView(cartId, { city, locationId }, appliedCouponCode, userId);
  },

  async updateItemQty(userId: string, cartItemId: string, qty: number): Promise<CartView> {
    const {
      id: cartId,
      city,
      locationId,
      appliedCouponCode,
    } = await cartRepository.getOrCreateCart(userId);

    if (qty <= 0) {
      await cartRepository.removeItem(cartId, cartItemId);
      return buildCartView(cartId, { city, locationId }, appliedCouponCode, userId);
    }

    const item = await cartRepository.findItemById(cartId, cartItemId);
    if (!item)
      throw new AppError("NOT_FOUND", "This item isn't in your bag.", HTTP_STATUS.NOT_FOUND);

    const stockBySizeId = await productRepository.getStockBySizeIds([item.sizeId]);
    const availableStock = stockBySizeId.get(item.sizeId) ?? 0;
    const clampedQty = Math.min(qty, availableStock);

    if (clampedQty <= 0) {
      await cartRepository.removeItem(cartId, cartItemId);
    } else {
      await cartRepository.updateItemQty(cartId, cartItemId, clampedQty);
    }

    return buildCartView(cartId, { city, locationId }, appliedCouponCode, userId);
  },

  async removeItem(userId: string, cartItemId: string): Promise<CartView> {
    const {
      id: cartId,
      city,
      locationId,
      appliedCouponCode,
    } = await cartRepository.getOrCreateCart(userId);
    await cartRepository.removeItem(cartId, cartItemId);
    return buildCartView(cartId, { city, locationId }, appliedCouponCode, userId);
  },

  async setLocation(userId: string, locationId: string): Promise<CartView> {
    const { label } = await locationService.resolveSelectableLocation(locationId);
    const { id: cartId, appliedCouponCode } = await cartRepository.getOrCreateCart(userId);
    await cartRepository.updateLocation(cartId, { locationId, city: label });
    return buildCartView(cartId, { city: label, locationId }, appliedCouponCode, userId);
  },

  async applyCoupon(userId: string, code: string): Promise<CartView> {
    const { id: cartId, city, locationId } = await cartRepository.getOrCreateCart(userId);
    const { couponLines } = await buildCartLines(cartId);

    await couponService.resolveForContext(code, {
      userId,
      paymentMethod: undefined,
      lines: couponLines,
      at: new Date(),
    });

    const normalizedCode = code.trim().toUpperCase();
    await cartRepository.updateAppliedCouponCode(cartId, normalizedCode);
    return buildCartView(cartId, { city, locationId }, normalizedCode, userId);
  },

  async removeCoupon(userId: string): Promise<CartView> {
    const { id: cartId, city, locationId } = await cartRepository.getOrCreateCart(userId);
    await cartRepository.updateAppliedCouponCode(cartId, null);
    return buildCartView(cartId, { city, locationId }, null, userId);
  },
};
