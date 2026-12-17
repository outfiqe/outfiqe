import { z } from "zod";

import { fulfilmentStatusSchema, paymentStatusSchema } from "@/features/orders/api/ordersSchemas";

export const FULFILMENT_MODE = {
  BRAND_SHIPS: "BRAND_SHIPS",
  OUTFIQE_LOGISTICS: "OUTFIQE_LOGISTICS",
} as const;
export const fulfilmentModeSchema = z.enum(FULFILMENT_MODE);
export type FulfilmentMode = z.infer<typeof fulfilmentModeSchema>;

export const PICKUP_STATUS = {
  AWAITING_BRAND: "AWAITING_BRAND",
  READY_FOR_PICKUP: "READY_FOR_PICKUP",
  PICKED_UP: "PICKED_UP",
  AT_HUB: "AT_HUB",
  IN_PARCEL: "IN_PARCEL",
  CANCELLED: "CANCELLED",
  RETURN_AT_HUB: "RETURN_AT_HUB",
  RETURNING_TO_BRAND: "RETURNING_TO_BRAND",
  RETURNED_TO_BRAND: "RETURNED_TO_BRAND",
} as const;
export const pickupStatusSchema = z.enum(PICKUP_STATUS);
export type PickupStatus = z.infer<typeof pickupStatusSchema>;

const orderFulfilmentSummarySchema = z.enum([
  "UNFULFILLED",
  "PARTIALLY_SHIPPED",
  "SHIPPED",
  "FULFILLED",
  "CANCELLED",
  "RETURNED",
]);
export type OrderFulfilmentSummary = z.infer<typeof orderFulfilmentSummarySchema>;

export const brandShipmentSummarySchema = z.object({
  id: z.string(),
  orderId: z.string(),
  orderCreatedAt: z.string(),
  status: fulfilmentStatusSchema,
  fulfilmentMode: fulfilmentModeSchema,
  pickupStatus: pickupStatusSchema.nullable(),
  carrier: z.string().nullable(),
  trackingNumber: z.string().nullable(),
  shippedAt: z.string().nullable(),
  deliveredAt: z.string().nullable(),
  cancellationRequestedAt: z.string().nullable(),
  itemCount: z.number(),
  totalQty: z.number(),
  firstItemImageUrl: z.string().nullable(),
  firstItemProductName: z.string(),
  shipToCity: z.string(),
  orderPaymentStatus: paymentStatusSchema,
  orderFulfilmentSummary: orderFulfilmentSummarySchema,
});
export type BrandShipmentSummary = z.infer<typeof brandShipmentSummarySchema>;

export const brandShipmentsPageSchema = z.object({
  items: z.array(brandShipmentSummarySchema),
  nextCursor: z.string().nullable(),
});
export type BrandShipmentsPage = z.infer<typeof brandShipmentsPageSchema>;

const brandShipmentItemSchema = z.object({
  id: z.string(),
  productId: z.string(),
  productName: z.string(),
  imageUrl: z.string().nullable(),
  sizeLabel: z.string(),
  qty: z.number(),
  refundedQty: z.number(),
  unitPrice: z.number(),
  listUnitPrice: z.number(),
});
export type BrandShipmentItem = z.infer<typeof brandShipmentItemSchema>;

const brandShipmentPayoutSchema = z.object({
  grossAmount: z.number(),
  platformFee: z.number(),
  gatewayFee: z.number(),
  netAmount: z.number(),
});

export const brandShipmentDetailSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  orderCreatedAt: z.string(),
  status: fulfilmentStatusSchema,
  fulfilmentMode: fulfilmentModeSchema,
  pickupStatus: pickupStatusSchema.nullable(),
  pickupCode: z.string().nullable(),
  readyForPickupAt: z.string().nullable(),
  carrier: z.string().nullable(),
  trackingNumber: z.string().nullable(),
  cancellationRequestedAt: z.string().nullable(),
  cancellationReason: z.string().nullable(),
  canReportUnavailable: z.boolean(),
  items: z.array(brandShipmentItemSchema),
  shipTo: z
    .object({
      fullName: z.string(),
      phone: z.string(),
      address: z.string(),
      city: z.string(),
      landmark: z.string().nullable(),
    })
    .nullable(),
  payout: brandShipmentPayoutSchema,
  shipToCity: z.string(),
  orderPaymentStatus: paymentStatusSchema,
  orderFulfilmentSummary: orderFulfilmentSummarySchema,
});
export type BrandShipmentDetail = z.infer<typeof brandShipmentDetailSchema>;

export const brandPickupSchema = z.object({
  fulfilmentGroupId: z.string(),
  pickupStatus: pickupStatusSchema,
  pickupCode: z.string(),
  readyForPickupAt: z.string().nullable(),
});

export const UNAVAILABLE_REPORT_STATUS = ["PENDING", "APPROVED", "REJECTED"] as const;

const unavailableItemReportSchema = z.object({
  id: z.string(),
  orderItemId: z.string(),
  productName: z.string(),
  sizeLabel: z.string(),
  qty: z.number(),
  reason: z.string(),
  status: z.enum(UNAVAILABLE_REPORT_STATUS),
  decisionNote: z.string().nullable(),
  createdAt: z.string(),
  decidedAt: z.string().nullable(),
});
export type UnavailableItemReport = z.infer<typeof unavailableItemReportSchema>;

export const unavailableItemReportsResponseSchema = z.object({
  requests: z.array(unavailableItemReportSchema),
});

export type ReportUnavailableItemsInput = {
  lines: { orderItemId: string; qty: number }[];
  reason: string;
};

export type AdvanceShipmentInput = {
  status: "PACKED" | "SHIPPED" | "DELIVERED";
  carrier?: string;
  trackingNumber?: string;
};
