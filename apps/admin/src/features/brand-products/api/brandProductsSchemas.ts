import { z } from "zod";

import type { DisclosureFieldName } from "../constants/brandProducts.constants";

export const PRODUCT_STATUS = {
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
} as const;

const brandProductSizeSchema = z.object({
  id: z.string(),
  label: z.string(),
  stock: z.number(),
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

export const brandProductSizeListSchema = z.array(brandProductSizeSchema);

export type StockAdjustment = { sizeId: string; delta: number };

export type ProductImage = { url: string; assetId: string | null };

export type ProductUpdateInput = Partial<{
  name: string;
  price: number;
  description: string;
  material: string;
  countryOfOrigin: string;
  careInstructions: string;
  warrantyTerms: string;
  manufacturerName: string;
  imageUrls: string[];
  imageAssetIds: (string | null)[];
}>;

export const assignableProductTypeSchema = z.object({
  id: z.string(),
  slug: z.string(),
  label: z.string(),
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
  categories: string[];
  sizeStandardId: string;
  sizes: { standardLabelId: string; stock: number }[];
  imageUrls?: string[];
  imageAssetIds?: (string | null)[];
} & Partial<Record<DisclosureFieldName, string>>;
