import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { deliveryZoneApi } from "../api/deliveryZoneApi";
import type { DeliveryQuote } from "../api/deliveryZoneSchemas";
import { useDeliveryQuote } from "./useDeliveryQuote";

vi.mock("../api/deliveryZoneApi", () => ({ deliveryZoneApi: { quote: vi.fn() } }));

const VALLEY_QUOTE: DeliveryQuote = {
  zoneId: "zone-valley",
  zoneName: "Kathmandu Valley",
  deliveryFee: 100,
  codHandlingFee: 50,
  freeDeliveryThreshold: 5000,
  estimatedDelivery: null,
};

const renderUseDeliveryQuote = (locationId: string | null, subtotal: number) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return renderHook(() => useDeliveryQuote(locationId, subtotal), { wrapper });
};

afterEach(() => {
  vi.mocked(deliveryZoneApi.quote).mockReset();
});

describe("useDeliveryQuote", () => {
  it("doesn't ask the server before a place is chosen", () => {
    const { result } = renderUseDeliveryQuote(null, 3000);

    expect(deliveryZoneApi.quote).not.toHaveBeenCalled();
    expect(result.current.data).toBeUndefined();
  });

  it("quotes the chosen place for the subtotal", async () => {
    vi.mocked(deliveryZoneApi.quote).mockResolvedValue(VALLEY_QUOTE);
    const { result } = renderUseDeliveryQuote("location-kathmandu", 3000);

    await waitFor(() => expect(result.current.data).toEqual(VALLEY_QUOTE));
    expect(deliveryZoneApi.quote).toHaveBeenCalledWith("location-kathmandu", 3000);
  });
});
