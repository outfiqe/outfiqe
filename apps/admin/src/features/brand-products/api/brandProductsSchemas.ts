import {
  type FitRange,
  PRODUCT_AUDIENCE_VALUES,
  type ProductAudience,
  THRIFT_CONDITION_VALUES,
  type ThriftCondition,
} from "@outfiqe/utils";
import { z } from "zod";

import type { DisclosureFieldName } from "../constants/brandProducts.constants";

export const PRODUCT_STATUS = {
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
} as const;

const fitRangeSchema = z.object({
  minHeightCm: z.number(),
  maxHeightCm: z.number(),
  minWeightKg: z.number(),
  maxWeightKg: z.number(),
});

const brandProductSizeSchema = z.object({
  id: z.string(),
  label: z.string(),
  stock: z.number(),
  fitRange: fitRangeSchema.nullable().default(null),
});
export type BrandProductSize = z.infer<typeof brandProductSizeSchema>;

export const DISCOUNT_TYPE = {
  PERCENT: "PERCENT",
  FIXED: "FIXED",
} as const;

export type DiscountType = (typeof DISCOUNT_TYPE)[keyof typeof DISCOUNT_TYPE];

export const productDiscountSchema = z.object({
  id: z.string(),
  discountType: z.enum(DISCOUNT_TYPE),
  percentBasisPoints: z.number().nullable(),
  fixedAmount: z.number().nullable(),
  startsAt: z.string(),
  endsAt: z.string().nullable(),
});
export type ProductDiscount = z.infer<typeof productDiscountSchema>;

export const brandProductSchema = z.object({
  id: z.string(),
  name: z.string(),
  price: z.number(),
  effectivePrice: z.number(),
  activeDiscount: productDiscountSchema.nullable().default(null),
  imageUrl: z.string().nullable(),
  imageUrls: z.array(z.string()),
  lowStock: z.boolean(),
  isSoldOut: z.boolean(),
  status: z.enum(PRODUCT_STATUS),
  sizes: z.array(brandProductSizeSchema),
  type: z.string(),
  categories: z.array(z.string()).default([]),
  categorySlugs: z.array(z.string()),
  audience: z.enum(PRODUCT_AUDIENCE_VALUES).nullable().default(null),
  isStretchable: z.boolean().nullable(),
  isThrift: z.boolean(),
  thriftConditionRating: z.enum(THRIFT_CONDITION_VALUES).nullable(),
  thriftConditionNotes: z.string().nullable(),
  description: z.string().nullish(),
  material: z.string().nullish(),
  countryOfOrigin: z.string().nullish(),
  careInstructions: z.string().nullish(),
  warrantyTerms: z.string().nullish(),
  manufacturerName: z.string().nullish(),
});
export type BrandProduct = z.infer<typeof brandProductSchema>;

export const brandProductPageSchema = z.object({
  products: z.array(brandProductSchema),
  nextCursor: z.string().nullable(),
});
export type BrandProductPage = z.infer<typeof brandProductPageSchema>;

export const audienceSummarySchema = z.object({ unlabelledCount: z.number() });
export type AudienceSummary = z.infer<typeof audienceSummarySchema>;

export const audienceLabelResultSchema = z.object({ updatedCount: z.number() });
export type AudienceLabelResult = z.infer<typeof audienceLabelResultSchema>;

export type AudienceLabelInput = { productIds: string[]; audience: ProductAudience };

export const brandProductSizeListSchema = z.array(brandProductSizeSchema);

export type StockAdjustment = { sizeId: string; delta: number };

export type ProductImage = { url: string; assetId: string | null };

export type ProductSizeInput = {
  standardLabelId: string;
  stock: number;
  fitRange?: FitRange;
};

export type ProductUpdateInput = Partial<{
  name: string;
  price: number;
  type: string;
  audience: ProductAudience;
  categories: string[];
  lowStock: boolean;
  sizeStandardId: string;
  sizes: ProductSizeInput[];
  isStretchable: boolean | null;
  isThrift: boolean;
  thriftConditionRating: ThriftCondition;
  thriftConditionNotes: string;
  description: string;
  material: string;
  countryOfOrigin: string;
  careInstructions: string;
  warrantyTerms: string;
  manufacturerName: string;
  imageUrls: string[];
  imageAssetIds: (string | null)[];
}>;

export type SizeChartInput = {
  isStretchable: boolean | null;
  sizes: { sizeId: string; fitRange: FitRange | null }[];
};

export const assignableProductTypeSchema = z.object({
  id: z.string(),
  slug: z.string(),
  label: z.string(),
  supportsFitRanges: z.boolean(),
});
export type AssignableProductType = z.infer<typeof assignableProductTypeSchema>;

export const assignableProductTypeListSchema = z.array(assignableProductTypeSchema);

export const productCategorySchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
});
export type ProductCategory = z.infer<typeof productCategorySchema>;

export const productCategoryListSchema = z.array(productCategorySchema);

export type ProductCreateInput = {
  name: string;
  price: number;
  type: string;
  audience?: ProductAudience;
  categories: string[];
  sizeStandardId: string;
  sizes: ProductSizeInput[];
  lowStock?: boolean;
  isStretchable?: boolean;
  isThrift?: boolean;
  thriftConditionRating?: ThriftCondition;
  thriftConditionNotes?: string;
  imageUrls?: string[];
  imageAssetIds?: (string | null)[];
} & Partial<Record<DisclosureFieldName, string>>;
