import { apiClient } from "@/shared/lib/apiClient";

import {
  type DeliveryQuote,
  deliveryQuoteSchema,
  type DeliveryZone,
  deliveryZoneSchema,
} from "./deliveryZoneSchemas";

export const deliveryZoneApi = {
  async list(): Promise<DeliveryZone[]> {
    const res = await apiClient.get<DeliveryZone[]>("/delivery-zones");
    return deliveryZoneSchema.array().parse(res.data);
  },

  async quote(locationId: string, subtotal: number): Promise<DeliveryQuote> {
    const res = await apiClient.get("/delivery-zones/quote", {
      params: { locationId, subtotal },
    });
    return deliveryQuoteSchema.parse(res.data);
  },
};
