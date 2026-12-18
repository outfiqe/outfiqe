import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/shared/lib/apiClient";

import { deliveryZoneApi } from "./deliveryZoneApi";

vi.mock("@/shared/lib/apiClient", () => ({ apiClient: { get: vi.fn() } }));

const valleyQuote = {
  zoneId: "zone-valley",
  zoneName: "Kathmandu Valley",
  deliveryFee: 100,
  codHandlingFee: 50,
  freeDeliveryThreshold: 5000,
  estimatedDelivery: { from: "2026-10-16", by: "2026-10-18" },
};

beforeEach(() => {
  vi.mocked(apiClient.get).mockReset();
});

describe("deliveryZoneApi.quote", () => {
  it("asks for the quote of a place and the bag subtotal", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ success: true, message: "OK", data: valleyQuote });

    const quote = await deliveryZoneApi.quote("location-kathmandu", 3000);

    expect(apiClient.get).toHaveBeenCalledWith("/delivery-zones/quote", {
      params: { locationId: "location-kathmandu", subtotal: 3000 },
    });
    expect(quote).toEqual(valleyQuote);
  });

  it("accepts a quote with no estimated delivery", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      success: true,
      message: "OK",
      data: { ...valleyQuote, estimatedDelivery: null },
    });

    const quote = await deliveryZoneApi.quote("location-kathmandu", 3000);

    expect(quote.estimatedDelivery).toBeNull();
  });
});
