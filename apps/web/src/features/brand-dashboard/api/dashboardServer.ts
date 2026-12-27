import "server-only";

import { serverApiRequest } from "@/shared/lib/serverApiClient";

import {
  type BrandProduct,
  type BrandProductPage,
  brandProductPageSchema,
  brandProductSchema,
} from "../products/api/brandProductsSchemas";
import { type BrandReturnPage, brandReturnPageSchema } from "../returns/api/brandReturnSchemas";
import {
  type BrandShipmentDetail,
  brandShipmentDetailSchema,
  type BrandShipmentsPage,
  brandShipmentsPageSchema,
} from "../shipments/api/brandFulfilmentSchemas";
import {
  type BrandPayoutSummary,
  brandPayoutSummarySchema,
} from "../wallet/api/brandPayoutSchemas";

export const getBrandPayoutSummaryServer = async (
  accessToken: string,
): Promise<BrandPayoutSummary> => {
  const raw = await serverApiRequest<BrandPayoutSummary>("/brand-payouts/me/summary", {
    accessToken,
  });
  return brandPayoutSummarySchema.parse(raw);
};

export const getBrandProductsFirstPageServer = async (
  accessToken: string,
): Promise<BrandProductPage> => {
  const raw = await serverApiRequest<BrandProductPage>("/products/mine", { accessToken });
  return brandProductPageSchema.parse(raw);
};

export const getBrandProductServer = async (
  accessToken: string,
  productId: string,
): Promise<BrandProduct> => {
  const raw = await serverApiRequest<BrandProduct>(`/products/mine/${productId}`, {
    accessToken,
  });
  return brandProductSchema.parse(raw);
};

export const getBrandShipmentsFirstPageServer = async (
  accessToken: string,
): Promise<BrandShipmentsPage> => {
  const raw = await serverApiRequest<BrandShipmentsPage>("/orders/brand/fulfilment-groups", {
    accessToken,
  });
  return brandShipmentsPageSchema.parse(raw);
};

export const getBrandShipmentServer = async (
  accessToken: string,
  groupId: string,
): Promise<BrandShipmentDetail> => {
  const raw = await serverApiRequest<BrandShipmentDetail>(
    `/orders/brand/fulfilment-groups/${groupId}`,
    { accessToken },
  );
  return brandShipmentDetailSchema.parse(raw);
};

export const getBrandReturnsFirstPageServer = async (
  accessToken: string,
): Promise<BrandReturnPage> => {
  const raw = await serverApiRequest<BrandReturnPage>("/logistics/brand/returns", { accessToken });
  return brandReturnPageSchema.parse(raw);
};
