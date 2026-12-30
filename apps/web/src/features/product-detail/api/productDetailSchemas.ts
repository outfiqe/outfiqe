import { z } from "zod";

import {
  productAudienceSchema,
  productTypeSchema,
  thriftConditionSchema,
} from "@/features/products/api/productSchemas";
import { responsiveImageSchema } from "@/shared/lib/responsiveImage";

const fitRangeSchema = z.object({
  minHeightCm: z.number(),
  maxHeightCm: z.number(),
  minWeightKg: z.number(),
  maxWeightKg: z.number(),
});

export const productSizeSchema = z.object({
  id: z.string(),
  label: z.string(),
  inStock: z.boolean(),
  fitRange: fitRangeSchema.nullable().default(null),
});
export type ProductSize = z.infer<typeof productSizeSchema>;

export const seenOnCreatorSchema = z.object({
  creatorId: z.string(),
  name: z.string(),
  handle: z.string(),
  heightCm: z.number().nullable(),
  sizeWorn: z.string().nullable(),
  lookId: z.string(),
  lookImageUrl: z.string(),
});
export type SeenOnCreator = z.infer<typeof seenOnCreatorSchema>;

export const productRatingSummarySchema = z.object({
  avgRating: z.number().nullable(),
  reviewCount: z.number(),
  rating1Count: z.number(),
  rating2Count: z.number(),
  rating3Count: z.number(),
  rating4Count: z.number(),
  rating5Count: z.number(),
});
export type ProductRatingSummary = z.infer<typeof productRatingSummarySchema>;

export const sellerDisclosureSchema = z.object({
  legalName: z.string(),
  registeredAddress: z.string(),
  panNumber: z.string(),
  vatNumber: z.string().nullable(),
  complaintContact: z.string(),
  returnTerms: z.string(),
});

export const productDetailSchema = z
  .object({
    id: z.string(),
    brand: z.object({ id: z.string(), name: z.string() }),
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
    isThrift: z.boolean(),
    thriftConditionRating: thriftConditionSchema.nullable(),
    thriftConditionNotes: z.string().nullable(),
    isSoldOut: z.boolean(),
    sizes: z.array(productSizeSchema),
    isStretchable: z.boolean().nullable().default(null),
    hasSizeChart: z.boolean().default(false),
    images: z.array(z.string()),
    wornByCount: z.number(),
    seenOnCreators: z.array(seenOnCreatorSchema),
    isSaved: z.boolean(),
    description: z.string().nullish(),
    material: z.string().nullish(),
    countryOfOrigin: z.string().nullish(),
    careInstructions: z.string().nullish(),
    warrantyTerms: z.string().nullish(),
    manufacturerName: z.string().nullish(),
    seller: sellerDisclosureSchema.nullish(),
  })
  .extend(productRatingSummarySchema.shape);
export type ProductDetail = z.infer<typeof productDetailSchema>;
