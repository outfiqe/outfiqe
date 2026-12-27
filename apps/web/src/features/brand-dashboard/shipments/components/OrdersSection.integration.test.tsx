import { mswServer } from "@test/integration/msw/server";
import { createQueryClientWrapper } from "@test/integration/queryClientWrapper";
import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/features/auth";

import { MISSING_PICKUP_LOCATION_MESSAGE } from "../../pickups/constants/pickupLocationMessages";
import { OrdersSection } from "./OrdersSection";

vi.mock("@/features/auth", () => ({ useAuth: vi.fn() }));
vi.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

const okJson = (data: unknown) => HttpResponse.json({ success: true, message: "ok", data });

const quietReliability = {
  windowDays: 30,
  incidentCount: 0,
  pickupCount: 0,
  incidentRatePercent: 0,
  isNewToPickup: true,
  level: "GOOD",
  incidents: [],
  nextCursor: null,
};

const renderOrders = () => render(<OrdersSection />, { wrapper: createQueryClientWrapper() });

beforeEach(() => {
  vi.mocked(useAuth).mockReturnValue({
    isAuthenticated: true,
    state: { user: { role: "BRAND_OWNER" } },
  } as ReturnType<typeof useAuth>);
  mswServer.use(
    http.get("/api/orders/brand/fulfilment-groups", () => okJson({ items: [], nextCursor: null })),
    http.get("/api/logistics/brand/pickup-locations", () => okJson({ pickupLocations: [] })),
    http.get("/api/logistics/brand/reliability", () => okJson(quietReliability)),
  );
});

describe("OrdersSection", () => {
  it("shows every brand the pickup banner, with returns on their own page", async () => {
    renderOrders();

    expect(await screen.findByText(MISSING_PICKUP_LOCATION_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByText("Returns coming back to you")).not.toBeInTheDocument();
    expect(await screen.findByText(/No sales yet/)).toBeInTheDocument();
    expect(screen.queryByText("Delivery problems")).not.toBeInTheDocument();
  });

  it("opens the shipment from its row and surfaces a cancellation request", async () => {
    mswServer.use(
      http.get("/api/orders/brand/fulfilment-groups", () =>
        okJson({
          items: [
            {
              id: "grp-1",
              orderId: "0123456789abcdef",
              orderCreatedAt: "2026-09-01T00:00:00.000Z",
              status: "PACKED",
              fulfilmentMode: "BRAND_SHIPS",
              pickupStatus: null,
              carrier: null,
              trackingNumber: null,
              shippedAt: null,
              deliveredAt: null,
              cancellationRequestedAt: "2026-09-02T00:00:00.000Z",
              itemCount: 3,
              totalQty: 4,
              firstItemImageUrl: null,
              firstItemProductName: "Linen Shirt",
              shipToCity: "Kathmandu",
              orderPaymentStatus: "DUE",
              orderFulfilmentSummary: "UNFULFILLED",
            },
          ],
          nextCursor: null,
        }),
      ),
    );
    renderOrders();

    const row = await screen.findByRole("link", { name: /Linen Shirt \+ 2 more/ });
    expect(row).toHaveAttribute("href", "/manage-orders/grp-1");
    expect(row).toHaveTextContent("Order #01234567");
    expect(row).toHaveTextContent("Ship to Kathmandu");
    expect(row).toHaveTextContent("Packed");
    expect(row).toHaveTextContent("Cancellation requested");
  });

  it("shows delivery problems once the brand has had one", async () => {
    mswServer.use(
      http.get("/api/logistics/brand/reliability", () =>
        okJson({
          ...quietReliability,
          incidentCount: 1,
          incidents: [
            {
              id: "incident-1",
              kind: "WASTED_VISIT",
              orderId: null,
              note: null,
              occurredAt: "2026-10-16T08:00:00.000Z",
            },
          ],
        }),
      ),
    );
    renderOrders();

    expect(await screen.findByText("Delivery problems")).toBeInTheDocument();
  });
});
