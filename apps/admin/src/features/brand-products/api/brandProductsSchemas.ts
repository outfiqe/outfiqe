import { z } from "zod";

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

export const brandProductSchema = z.object({
  id: z.string(),
  name: z.string(),
  price: z.number(),
  effectivePrice: z.number(),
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
