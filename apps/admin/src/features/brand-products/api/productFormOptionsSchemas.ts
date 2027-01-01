import { z } from "zod";

const assignableProductTypeSchema = z.object({
  id: z.string(),
  slug: z.string(),
  label: z.string(),
  supportsFitRanges: z.boolean(),
});
export type AssignableProductType = z.infer<typeof assignableProductTypeSchema>;

export const assignableProductTypeListSchema = z.array(assignableProductTypeSchema);

const productCategorySchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
});
export type ProductCategory = z.infer<typeof productCategorySchema>;

export const productCategoryListSchema = z.array(productCategorySchema);
