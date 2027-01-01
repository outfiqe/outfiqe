import type { ApiClient } from "../client";
import {
  type AudienceLabelInput,
  type AudienceLabelResult,
  audienceLabelResultSchema,
  type AudienceSummary,
  audienceSummarySchema,
  type BrandProduct,
  type BrandProductPage,
  brandProductPageSchema,
  brandProductSchema,
  type BrandProductSize,
  brandProductSizeListSchema,
  type ProductCreateInput,
  type ProductDiscount,
  productDiscountSchema,
  type ProductUpdateInput,
  type SetProductDiscountInput,
  type SizeChartInput,
  type StockAdjustment,
  type UpdateProductDiscountInput,
} from "./brandProductSchemas";

export * from "./brandProductQueryKeys";
export * from "./brandProductSchemas";

const PRODUCTS_PATH = "/products";
const OWN_PRODUCTS_PATH = `${PRODUCTS_PATH}/mine`;

type BrandProductListFilters = { search?: string; cursor?: string };

export const createBrandProductsApi = (client: ApiClient) => ({
  async list({ search, cursor }: BrandProductListFilters = {}): Promise<BrandProductPage> {
    const { data } = await client.get<BrandProductPage>(OWN_PRODUCTS_PATH, {
      params: { search, cursor },
    });
    return brandProductPageSchema.parse(data);
  },

  async listUnlabelled(cursor?: string): Promise<BrandProductPage> {
    const { data } = await client.get<BrandProductPage>(OWN_PRODUCTS_PATH, {
      params: { cursor, isUnlabelled: true },
    });
    return brandProductPageSchema.parse(data);
  },

  async getAudienceSummary(): Promise<AudienceSummary> {
    const { data } = await client.get<AudienceSummary>(`${OWN_PRODUCTS_PATH}/audience-summary`);
    return audienceSummarySchema.parse(data);
  },

  async labelAudience(input: AudienceLabelInput): Promise<AudienceLabelResult> {
    const { data } = await client.patch<AudienceLabelResult>(
      `${OWN_PRODUCTS_PATH}/audience`,
      input,
    );
    return audienceLabelResultSchema.parse(data);
  },

  async get(productId: string): Promise<BrandProduct> {
    const { data } = await client.get<BrandProduct>(`${OWN_PRODUCTS_PATH}/${productId}`);
    return brandProductSchema.parse(data);
  },

  async create(input: ProductCreateInput): Promise<BrandProduct> {
    const { data } = await client.post<BrandProduct>(PRODUCTS_PATH, input);
    return brandProductSchema.parse(data);
  },

  async update(productId: string, input: ProductUpdateInput): Promise<BrandProduct> {
    const { data } = await client.patch<BrandProduct>(`${PRODUCTS_PATH}/${productId}`, input);
    return brandProductSchema.parse(data);
  },

  async updateSizeChart(productId: string, sizeChart: SizeChartInput): Promise<BrandProduct> {
    const { data } = await client.put<BrandProduct>(
      `${PRODUCTS_PATH}/${productId}/size-chart`,
      sizeChart,
    );
    return brandProductSchema.parse(data);
  },

  async adjustStock(
    productId: string,
    adjustments: StockAdjustment[],
  ): Promise<BrandProductSize[]> {
    const { data } = await client.patch<BrandProductSize[]>(`${PRODUCTS_PATH}/${productId}/stock`, {
      adjustments,
    });
    return brandProductSizeListSchema.parse(data);
  },

  async remove(productId: string): Promise<void> {
    await client.del(`${PRODUCTS_PATH}/${productId}`);
  },

  async setDiscount(productId: string, input: SetProductDiscountInput): Promise<ProductDiscount> {
    const { data } = await client.post<ProductDiscount>(
      `${PRODUCTS_PATH}/${productId}/discount`,
      input,
    );
    return productDiscountSchema.parse(data);
  },

  async updateDiscount(
    productId: string,
    input: UpdateProductDiscountInput,
  ): Promise<ProductDiscount> {
    const { data } = await client.patch<ProductDiscount>(
      `${PRODUCTS_PATH}/${productId}/discount`,
      input,
    );
    return productDiscountSchema.parse(data);
  },

  async removeDiscount(productId: string): Promise<void> {
    await client.del(`${PRODUCTS_PATH}/${productId}/discount`);
  },
});

export type BrandProductsApi = ReturnType<typeof createBrandProductsApi>;
