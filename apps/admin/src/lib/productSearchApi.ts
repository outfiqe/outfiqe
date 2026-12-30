import { z } from "zod";

import { apiClient } from "./apiClient";

export const productSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  brand: z.string(),
  price: z.number(),
});
export type ProductSummary = z.infer<typeof productSummarySchema>;

const productSearchPageSchema = z.object({ products: z.array(productSummarySchema) });
type ProductSearchPage = z.infer<typeof productSearchPageSchema>;

export const productSearchApi = {
  async search(query: string): Promise<ProductSummary[]> {
    const res = await apiClient.get<ProductSearchPage>(`/products?q=${encodeURIComponent(query)}`);
    return productSearchPageSchema.parse(res.data).products;
  },
};
