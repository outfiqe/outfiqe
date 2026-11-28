import { IDEMPOTENCY_HEADER } from "@outfiqe/client";
import { z } from "zod";

import type { Order } from "@/features/orders";
import { orderSchema } from "@/features/orders";
import { apiClient } from "@/shared/lib/apiClient";
import { getSessionId } from "@/shared/lib/sessionId";

import type { BuyNowLine, CheckoutInput } from "./checkoutSchemas";

const buyNowCouponPreviewSchema = z.object({
  code: z.string(),
  discountAmount: z.number(),
  prepaidOnly: z.boolean(),
});
export type BuyNowCouponPreview = z.infer<typeof buyNowCouponPreviewSchema>;

const codEligibilitySchema = z.object({
  isCashOnDeliveryAllowed: z.boolean(),
  refusalLimit: z.number(),
  windowDays: z.number(),
});
export type CodEligibility = z.infer<typeof codEligibilitySchema>;

const deliveryCoverageSchema = z.object({
  canDeliver: z.boolean(),
  canPayCashOnDelivery: z.boolean(),
  undeliverableBrands: z.array(z.object({ id: z.string(), name: z.string() })),
});
export type DeliveryCoverage = z.infer<typeof deliveryCoverageSchema>;

export const checkoutApi = {
  async submit(
    input: CheckoutInput,
    idempotencyKey: string,
    buyNow?: BuyNowLine,
    couponCode?: string,
  ): Promise<Order> {
    const res = await apiClient.post<Order>(
      "/orders/checkout",
      { ...input, sessionId: getSessionId(), buyNow, couponCode },
      { headers: { [IDEMPOTENCY_HEADER]: idempotencyKey } },
    );
    return orderSchema.parse(res.data);
  },

  async previewBuyNowCoupon(code: string, line: BuyNowLine): Promise<BuyNowCouponPreview> {
    const res = await apiClient.post<BuyNowCouponPreview>("/coupons/preview-buy-now", {
      code,
      ...line,
    });
    return buyNowCouponPreviewSchema.parse(res.data);
  },

  async getDeliveryCoverage(
    city: string,
    buyNowProductId: string | undefined,
  ): Promise<DeliveryCoverage> {
    const res = await apiClient.get<DeliveryCoverage>("/orders/checkout/delivery-coverage", {
      params: buyNowProductId ? { city, buyNowProductId } : { city },
    });
    return deliveryCoverageSchema.parse(res.data);
  },

  async getCodEligibility(phone: string): Promise<CodEligibility> {
    const res = await apiClient.get<CodEligibility>("/logistics/cod-eligibility", {
      params: phone ? { phone } : {},
    });
    return codEligibilitySchema.parse(res.data);
  },
};
