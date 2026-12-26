import { API_BASE, mockBrandWorkspace, respondWithData } from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { BrandOrdersPage } from "./BrandOrdersPage";

const GROUPS_URL = `${API_BASE}/orders/brand/fulfilment-groups`;

const shipment = (overrides: Record<string, unknown> = {}) => ({
  id: "g-1",
  orderId: "11111111-aaaa-bbbb-cccc-222222222222",
  orderCreatedAt: "2026-12-01T00:00:00.000Z",
  status: "PLACED",
  fulfilmentMode: "OUTFIQE_LOGISTICS",
  pickupStatus: "AWAITING_BRAND",
  carrier: null,
  trackingNumber: null,
  shippedAt: null,
  deliveredAt: null,
  cancellationRequestedAt: null,
  itemCount: 2,
  totalQty: 3,
  firstItemImageUrl: null,
  firstItemProductName: "Linen shirt",
  shipToCity: "Pokhara",
  orderPaymentStatus: "PAID",
  orderFulfilmentSummary: "UNFULFILLED",
  ...overrides,
});

const serveShipments = (items: unknown[], nextCursor: string | null = null) =>
  mswServer.use(http.get(GROUPS_URL, () => respondWithData({ items, nextCursor })));

describe("BrandOrdersPage", () => {
  it("lists shipments with their order number, city and stage", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view"] });
    serveShipments([shipment()]);
    renderWithRouter(<BrandOrdersPage />, { path: "/brand/orders" });

    const row = await screen.findByRole("link", { name: /Linen shirt \+ 1 more/ });
    expect(row).toHaveAttribute("href", "/brand/orders/g-1");
    expect(row).toHaveTextContent("Order #11111111");
    expect(row).toHaveTextContent("Ship to Pokhara");
    expect(row).toHaveTextContent("To pack");
  });

  it("flags a shipment that has a cancellation request", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view"] });
    serveShipments([shipment({ cancellationRequestedAt: "2026-12-02T00:00:00.000Z" })]);
    renderWithRouter(<BrandOrdersPage />, { path: "/brand/orders" });

    expect(await screen.findByText("Cancellation requested")).toBeInTheDocument();
  });

  it("shows an empty line when there are no orders", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view"] });
    serveShipments([]);
    renderWithRouter(<BrandOrdersPage />, { path: "/brand/orders" });

    expect(await screen.findByText(/No orders yet/)).toBeInTheDocument();
  });

  it("sends the search text and names it when nothing matches", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view"] });
    const searches: (string | null)[] = [];
    mswServer.use(
      http.get(GROUPS_URL, ({ request }) => {
        searches.push(new URL(request.url).searchParams.get("search"));
        return respondWithData({ items: [], nextCursor: null });
      }),
    );
    renderWithRouter(<BrandOrdersPage />, { path: "/brand/orders" });

    await userEvent.type(await screen.findByRole("textbox", { name: "Search orders" }), "scarf");

    expect(await screen.findByText('No orders match "scarf".')).toBeInTheDocument();
    expect(searches).toContain("scarf");
  });

  it("shows an error banner when the list fails", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view"] });
    mswServer.use(
      http.get(GROUPS_URL, () =>
        HttpResponse.json({ success: false, message: "Orders are down." }, { status: 500 }),
      ),
    );
    renderWithRouter(<BrandOrdersPage />, { path: "/brand/orders" });

    expect(await screen.findByText("Orders are down.")).toBeInTheDocument();
  });

  it("loads more shipments", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view"] });
    mswServer.use(
      http.get(GROUPS_URL, ({ request }) => {
        const isSecondPage = new URL(request.url).searchParams.get("cursor") === "c-1";
        return respondWithData(
          isSecondPage
            ? {
                items: [shipment({ id: "g-2", firstItemProductName: "Wool scarf", itemCount: 1 })],
                nextCursor: null,
              }
            : { items: [shipment()], nextCursor: "c-1" },
        );
      }),
    );
    renderWithRouter(<BrandOrdersPage />, { path: "/brand/orders" });

    await userEvent.click(await screen.findByRole("button", { name: "Load more" }));

    expect(await screen.findByText("Wool scarf")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Load more" })).toBeNull());
  });

  it("says so when the role cannot view orders", async () => {
    mockBrandWorkspace({ permissionKeys: ["products:view"] });
    renderWithRouter(<BrandOrdersPage />, { path: "/brand/orders" });

    expect(
      await screen.findByRole("heading", { name: "You don't have access to this page" }),
    ).toBeInTheDocument();
  });
});
