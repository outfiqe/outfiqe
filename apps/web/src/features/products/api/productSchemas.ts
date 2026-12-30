import { PRODUCT_AUDIENCE_VALUES, THRIFT_CONDITION_VALUES } from "@outfiqe/utils";
import { z } from "zod";

import { responsiveImageSchema } from "@/shared/lib/responsiveImage";

export const productTypeSchema = z.string();

export const thriftConditionSchema = z.enum(THRIFT_CONDITION_VALUES);
export type ThriftCondition = z.infer<typeof thriftConditionSchema>;

export const productAudienceSchema = z.enum(PRODUCT_AUDIENCE_VALUES);

export const publicProductSchema = z.object({
  id: z.string(),
  brand: z.string(),
  name: z.string(),
  price: z.number(),
  effectivePrice: z.number(),
  discountPercent: z.number().nullable(),
  type: productTypeSchema,
  categorySlugs: z.array(z.string()),
  imageUrl: z.string().nullable(),
  image: responsiveImageSchema.nullish(),
  audience: productAudienceSchema.nullish(),
  lowStock: z.boolean(),
  isNew: z.boolean(),
  isSaved: z.boolean(),
  isThrift: z.boolean(),
  thriftConditionRating: thriftConditionSchema.nullable(),
  thriftConditionNotes: z.string().nullable(),
  isSoldOut: z.boolean(),
  creatorBuyerCount: z.number(),
  unitsSold: z.number(),
  avgRating: z.number().nullable(),
  reviewCount: z.number(),
});
export type PublicProduct = z.infer<typeof publicProductSchema>;

export const productSuggestionSchema = z.object({
  id: z.string(),
  name: z.string(),
  brand: z.string(),
  imageUrl: z.string().nullable(),
});
export type ProductSuggestion = z.infer<typeof productSuggestionSchema>;

export const productPageSchema = z.object({
  products: z.array(publicProductSchema),
  nextCursor: z.string().nullable(),
  total: z.number(),
  brandCount: z.number(),
});
export type ProductPage = z.infer<typeof productPageSchema>;
