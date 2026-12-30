import {
  FIT_OUTCOME,
  type FitMeasurements,
  type FitRange,
  type FitSizeMatch,
  recommendFitSize,
} from "@outfiqe/utils";

import { toResponsiveImage } from "#lib/responsive-image.utils.js";
import type { ActivityChanges } from "#modules/brand-activity/brand-activity.types.js";
import {
  computeDiscountPercent,
  resolveBrandFundedUnitPrice,
  toActiveBrandDiscount,
} from "#modules/discounts/discount.utils.js";

import { LOW_STOCK_THRESHOLD, NEW_ARRIVAL_WINDOW_MS } from "./product.constants.js";
import type {
  BrandProductSize,
  DiscountActivityState,
  ProductActivitySource,
  ProductActivityState,
  ProductBrandSummary,
  ProductDiscountRecord,
  ProductDiscountView,
  ProductForReview,
  ProductReviewSummary,
  ProductSuggestion,
  ProductWithBrand,
  ProductWithOptionalStock,
  ProductWithStockAndSizes,
  ProductWithStockSizesAndImages,
  PublicProduct,
  SizeStockDelta,
  StockLine,
} from "./product.types.js";

export const toDiscountView = (discount: ProductDiscountRecord): ProductDiscountView => ({
  id: discount.id,
  discountType: discount.discountType,
  percentBasisPoints: discount.percentBasisPoints,
  fixedAmount: discount.fixedAmount,
  startsAt: discount.startsAt.toISOString(),
  endsAt: discount.endsAt?.toISOString() ?? null,
});

export const toSuggestion = ({
  id,
  name,
  brand,
  imageUrl,
}: ProductWithBrand): ProductSuggestion => ({
  id,
  name,
  brand: brand.name,
  imageUrl,
});

export const isNew = (createdAt: Date): boolean =>
  Date.now() - createdAt.getTime() <= NEW_ARRIVAL_WINDOW_MS;

export const sumStock = (sizes: { stock: number }[]): number =>
  sizes.reduce((total, size) => total + size.stock, 0);

const NO_QTY_YET = 0;

export const mergeStockLinesBySize = (lines: StockLine[]): StockLine[] => {
  const qtyBySizeId = new Map<string, number>();
  for (const { sizeId, qty } of lines) {
    qtyBySizeId.set(sizeId, (qtyBySizeId.get(sizeId) ?? NO_QTY_YET) + qty);
  }
  return [...qtyBySizeId.entries()]
    .map(([sizeId, qty]) => ({ sizeId, qty }))
    .sort((left, right) => left.sizeId.localeCompare(right.sizeId));
};

export const isLowStock = (totalStock: number): boolean =>
  totalStock > 0 && totalStock <= LOW_STOCK_THRESHOLD;

export const isThriftSoldOut = (isThrift: boolean, totalStock: number | undefined): boolean =>
  isThrift && totalStock !== undefined && totalStock <= 0;

export const toPublicProduct = (product: ProductWithOptionalStock): PublicProduct => {
  const {
    id,
    brand,
    name,
    price,
    productType,
    categories,
    imageUrl,
    totalStock,
    lowStock,
    audience,
    isThrift,
    thriftConditionRating,
    thriftConditionNotes,
    createdAt,
    creatorBuyerCount,
    unitsSold,
    avgRating,
    reviewCount,
    rating1Count,
    rating2Count,
    rating3Count,
    rating4Count,
    rating5Count,
    discounts,
    images,
  } = product;
  const effectivePrice = resolveBrandFundedUnitPrice(price, toActiveBrandDiscount(discounts?.[0]));
  return {
    id,
    brand: brand.name,
    name,
    price,
    effectivePrice,
    discountPercent: computeDiscountPercent(price, effectivePrice),
    type: productType.slug,
    categorySlugs: categories.map((category) => category.slug),
    imageUrl,
    image: imageUrl ? toResponsiveImage(imageUrl, images?.[0]?.imageAsset ?? null) : null,
    audience,
    lowStock: totalStock === undefined ? lowStock : isLowStock(totalStock),
    isNew: isNew(createdAt),
    isSaved: false,
    isThrift,
    thriftConditionRating,
    thriftConditionNotes,
    isSoldOut: isThriftSoldOut(isThrift, totalStock),
    creatorBuyerCount: creatorBuyerCount ?? 0,
    unitsSold: unitsSold ?? 0,
    avgRating,
    reviewCount,
    rating1Count,
    rating2Count,
    rating3Count,
    rating4Count,
    rating5Count,
  };
};

export const toBrandSummary = ({
  categories,
  images,
  brand: _brand,
  productType,
  productTypeId: _productTypeId,
  totalStock,
  lowStock: _lowStock,
  isThrift,
  discounts,
  price,
  ...rest
}: ProductWithStockSizesAndImages): ProductBrandSummary => {
  const [activeDiscountRecord] = discounts ?? [];
  return {
    ...rest,
    isThrift,
    price,
    effectivePrice: resolveBrandFundedUnitPrice(price, toActiveBrandDiscount(activeDiscountRecord)),
    activeDiscount: activeDiscountRecord ? toDiscountView(activeDiscountRecord) : null,
    type: productType.slug,
    categories: categories.map((category) => category.name),
    categorySlugs: categories.map((category) => category.slug),
    imageUrls: images.map((image) => image.url),
    lowStock: isLowStock(totalStock),
    isSoldOut: isThriftSoldOut(isThrift, totalStock),
  };
};

export const toReviewSummary = ({
  categories,
  ...rest
}: ProductForReview): ProductReviewSummary => ({
  ...rest,
  categories: categories.map((category) => category.name),
});

export const hasCompleteSizeChart = (
  supportsFitRanges: boolean,
  sizes: { fitRange: FitRange | null }[],
): boolean =>
  supportsFitRanges && sizes.length > 0 && sizes.every(({ fitRange }) => fitRange !== null);

const OUT_OF_STOCK = 0;

export const recommendInStockFitSize = (
  { sizes, isStretchable }: Pick<ProductWithStockAndSizes, "sizes" | "isStretchable">,
  measurements: FitMeasurements,
): FitSizeMatch | null => {
  const inStockSizes = sizes
    .filter(({ stock }) => stock > OUT_OF_STOCK)
    .map(({ id, label, fitRange }) => ({ sizeId: id, label, fitRange }));
  const recommendation = recommendFitSize(inStockSizes, measurements, isStretchable);

  switch (recommendation.outcome) {
    case FIT_OUTCOME.SINGLE:
    case FIT_OUTCOME.BETWEEN_SIZES:
      return recommendation.primary;
    case FIT_OUTCOME.NO_FIT:
      return recommendation.nearest;
    case FIT_OUTCOME.NO_CHART:
      return null;
  }
};

export const NO_DISCOUNT_ACTIVITY_STATE: DiscountActivityState = {
  discountType: null,
  percentBasisPoints: null,
  fixedAmount: null,
  startsAt: null,
  endsAt: null,
};

export const toProductActivityState = ({
  categories,
  images,
  sizes,
  ...scalarFields
}: ProductActivitySource): ProductActivityState => ({
  ...scalarFields,
  categories: categories.map(({ slug }) => slug).sort(),
  images: images.map(({ url }) => url),
  sizes: sizes.map(({ label }) => label),
  sizeFitRanges: Object.fromEntries(sizes.map(({ label, fitRange }) => [label, fitRange])),
});

export const toStockChanges = (
  sizesAfter: BrandProductSize[],
  adjustments: SizeStockDelta[],
): ActivityChanges => {
  const netDeltaBySizeId = new Map<string, number>();
  for (const { sizeId, delta } of adjustments) {
    netDeltaBySizeId.set(sizeId, (netDeltaBySizeId.get(sizeId) ?? 0) + delta);
  }

  const changes: ActivityChanges = {};
  for (const { id, label, stock } of sizesAfter) {
    const netDelta = netDeltaBySizeId.get(id);
    if (netDelta) changes[label] = { from: stock - netDelta, to: stock };
  }
  return changes;
};
