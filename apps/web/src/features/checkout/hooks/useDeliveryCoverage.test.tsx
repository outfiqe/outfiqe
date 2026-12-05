import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { checkoutApi, type DeliveryCoverage } from "../api/checkoutApi";
import { useDeliveryCoverage } from "./useDeliveryCoverage";

vi.mock("../api/checkoutApi", () => ({
  checkoutApi: { getDeliveryCoverage: vi.fn() },
}));

const DELIVERABLE: DeliveryCoverage = {
  canDeliver: true,
  canPayCashOnDelivery: true,
  isAreaServed: true,
  undeliverableBrands: [],
  quote: {
    deliveryFee: 100,
    codHandlingFee: 50,
    freeDeliveryThreshold: 5000,
    estimatedDelivery: { from: "2026-10-16", by: "2026-10-18" },
  },
};

const renderUseDeliveryCoverage = (
  locationId: string | null,
  buyNowLine?: { productId: string; qty: number },
) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return renderHook(() => useDeliveryCoverage(locationId, buyNowLine), { wrapper });
};

afterEach(() => {
  vi.mocked(checkoutApi.getDeliveryCoverage).mockReset();
});

describe("useDeliveryCoverage", () => {
  it("doesn't ask the server until a place is chosen", () => {
    const { result } = renderUseDeliveryCoverage(null);

    expect(checkoutApi.getDeliveryCoverage).not.toHaveBeenCalled();
    expect(result.current).toEqual({ coverage: null, isChecking: false, hasCheckFailed: false });
  });

  it("checks the chosen place for the Buy Now line and returns the answer", async () => {
    vi.mocked(checkoutApi.getDeliveryCoverage).mockResolvedValue(DELIVERABLE);
    const buyNowLine = { productId: "product-1", qty: 2 };
    const { result } = renderUseDeliveryCoverage("location-lalitpur", buyNowLine);

    expect(result.current.isChecking).toBe(true);
    await waitFor(() => expect(result.current.coverage).toEqual(DELIVERABLE));
    expect(result.current.isChecking).toBe(false);
    expect(checkoutApi.getDeliveryCoverage).toHaveBeenCalledWith("location-lalitpur", buyNowLine);
  });

  it("reports a failed check so checkout can fall back to the server's own check", async () => {
    vi.mocked(checkoutApi.getDeliveryCoverage).mockRejectedValue(new Error("offline"));
    const { result } = renderUseDeliveryCoverage("location-lalitpur");

    await waitFor(() => expect(result.current.hasCheckFailed).toBe(true));
  });
});
