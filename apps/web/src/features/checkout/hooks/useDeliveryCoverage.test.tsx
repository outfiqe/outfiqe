import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { checkoutApi } from "../api/checkoutApi";
import { useDeliveryCoverage } from "./useDeliveryCoverage";

vi.mock("../api/checkoutApi", () => ({
  checkoutApi: { getDeliveryCoverage: vi.fn() },
}));

vi.mock("@outfiqe/hooks", () => ({
  useDebouncedValue: <T,>(value: T) => value,
}));

const DELIVERABLE = { canDeliver: true, canPayCashOnDelivery: true, undeliverableBrands: [] };

const renderUseDeliveryCoverage = (city: string, buyNowProductId?: string) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return renderHook(() => useDeliveryCoverage(city, buyNowProductId), { wrapper });
};

afterEach(() => {
  vi.mocked(checkoutApi.getDeliveryCoverage).mockReset();
});

describe("useDeliveryCoverage", () => {
  it("doesn't ask the server until a city is chosen", () => {
    const { result } = renderUseDeliveryCoverage("  ");

    expect(checkoutApi.getDeliveryCoverage).not.toHaveBeenCalled();
    expect(result.current).toEqual({ coverage: null, isChecking: false, hasCheckFailed: false });
  });

  it("checks the trimmed city for the Buy Now product and returns the answer", async () => {
    vi.mocked(checkoutApi.getDeliveryCoverage).mockResolvedValue(DELIVERABLE);
    const { result } = renderUseDeliveryCoverage(" Lalitpur ", "product-1");

    expect(result.current.isChecking).toBe(true);
    await waitFor(() => expect(result.current.coverage).toEqual(DELIVERABLE));
    expect(result.current.isChecking).toBe(false);
    expect(checkoutApi.getDeliveryCoverage).toHaveBeenCalledWith("Lalitpur", "product-1");
  });

  it("reports a failed check so checkout can fall back to the server's own check", async () => {
    vi.mocked(checkoutApi.getDeliveryCoverage).mockRejectedValue(new Error("offline"));
    const { result } = renderUseDeliveryCoverage("Lalitpur");

    await waitFor(() => expect(result.current.hasCheckFailed).toBe(true));
  });
});
