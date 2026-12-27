import { API_BASE, mockBrandWorkspace, respondWithData } from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { BrandOverviewPage } from "./BrandOverviewPage";

const OVERVIEW_URL = `${API_BASE}/brands/me/overview`;

const shipment = {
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
  itemCount: 1,
  totalQty: 1,
  firstItemImageUrl: null,
  firstItemProductName: "Linen shirt",
  shipToCity: "Pokhara",
  orderPaymentStatus: "PAID",
  orderFulfilmentSummary: "UNFULFILLED",
};

const overview = (overrides: Record<string, unknown> = {}) => ({
  kpis: {
    lifetimeRevenue: 90_000,
    periodDays: 30,
    periodRevenue: 12_000,
    previousPeriodRevenue: 10_000,
    periodOrderCount: 6,
    availablePayout: 7_000,
    pendingPayout: 2_000,
    productCount: 14,
    lowStockCount: 2,
    unfulfilledItemCount: 3,
  },
  trend: [{ date: "2026-12-01", revenue: 12_000, orderCount: 6 }],
  topProducts: [{ id: "p-1", name: "Linen shirt", imageUrl: null, unitsSold: 5, revenue: 9_000 }],
  lowStockProducts: [{ id: "p-2", name: "Wool scarf", imageUrl: null, stockLeft: 1 }],
  recentOrders: [shipment],
  ...overrides,
});

const serveOverview = (data: unknown = overview()) =>
  mswServer.use(http.get(OVERVIEW_URL, () => respondWithData(data)));

describe("BrandOverviewPage", () => {
  it("shows the numbers the brand owner sees on the main site", async () => {
    mockBrandWorkspace({ isSuperAdmin: true });
    serveOverview();
    renderWithRouter(<BrandOverviewPage />, { path: "/brand" });

    expect(await screen.findByText("Revenue (30 days)")).toBeInTheDocument();
    expect(screen.getAllByText("Rs. 12,000").length).toBeGreaterThan(0);
    expect(screen.getByText("5 sold")).toBeInTheDocument();
    expect(screen.getByText("Wool scarf")).toBeInTheDocument();
    expect(screen.getByText("1 item left")).toBeInTheDocument();
  });

  it("asks the API for the period the chip selects", async () => {
    mockBrandWorkspace({ isSuperAdmin: true });
    const requestedDays: (string | null)[] = [];
    mswServer.use(
      http.get(OVERVIEW_URL, ({ request }) => {
        requestedDays.push(new URL(request.url).searchParams.get("days"));
        return respondWithData(overview());
      }),
    );
    renderWithRouter(<BrandOverviewPage />, { path: "/brand" });

    await userEvent.click(await screen.findByRole("button", { name: "Last 7 days" }));

    await waitFor(() => expect(requestedDays).toContain("7"));
    expect(requestedDays[0]).toBe("30");
  });

  it("shows the money cards only to a role that can view earnings", async () => {
    mockBrandWorkspace({ permissionKeys: ["overview:view"] });
    serveOverview();
    renderWithRouter(<BrandOverviewPage />, { path: "/brand" });

    await screen.findByText("Revenue (30 days)");

    expect(screen.queryByText("Your money")).not.toBeInTheDocument();
    expect(screen.queryByText("Pending payout")).not.toBeInTheDocument();
    expect(screen.queryByText("Recent orders")).not.toBeInTheDocument();
  });

  it("shows money and recent orders to a role that holds those permissions", async () => {
    mockBrandWorkspace({ permissionKeys: ["overview:view", "earnings:view", "orders:view"] });
    serveOverview();
    renderWithRouter(<BrandOverviewPage />, { path: "/brand" });

    const money = (await screen.findByText("Your money")).closest("section");
    expect(within(money as HTMLElement).getByText("Rs. 7,000")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Linen shirt/ })).toHaveAttribute(
      "href",
      "/brand/orders/g-1",
    );
  });

  it("links best sellers and running low to the product for a role that can view products", async () => {
    mockBrandWorkspace({ permissionKeys: ["overview:view", "products:view"] });
    serveOverview();
    renderWithRouter(<BrandOverviewPage />, { path: "/brand" });

    expect(await screen.findByRole("link", { name: /Wool scarf/ })).toHaveAttribute(
      "href",
      "/brand/products/p-2",
    );
    expect(screen.getByRole("link", { name: /5 sold/ })).toHaveAttribute(
      "href",
      "/brand/products/p-1",
    );
    expect(screen.queryByText("Available payout")).not.toBeInTheDocument();
  });

  it("shows friendly empty lines for a brand with no sales yet", async () => {
    mockBrandWorkspace({ isSuperAdmin: true });
    serveOverview(overview({ topProducts: [], lowStockProducts: [], recentOrders: [] }));
    renderWithRouter(<BrandOverviewPage />, { path: "/brand" });

    expect(await screen.findByText("No sales in this period.")).toBeInTheDocument();
    expect(screen.getByText("Nothing is running low.")).toBeInTheDocument();
    expect(screen.getByText(/No sales yet\./)).toBeInTheDocument();
  });

  it("shows a loading state while the overview is on its way", async () => {
    mockBrandWorkspace({ isSuperAdmin: true });
    mswServer.use(http.get(OVERVIEW_URL, () => delay("infinite")));
    renderWithRouter(<BrandOverviewPage />, { path: "/brand" });

    expect(await screen.findByRole("status", { name: "Loading overview" })).toBeInTheDocument();
  });

  it("shows an error banner when the overview cannot be loaded", async () => {
    mockBrandWorkspace({ isSuperAdmin: true });
    mswServer.use(
      http.get(OVERVIEW_URL, () =>
        HttpResponse.json({ success: false, message: "Overview is down." }, { status: 500 }),
      ),
    );
    renderWithRouter(<BrandOverviewPage />, { path: "/brand" });

    expect(await screen.findByText("Overview is down.")).toBeInTheDocument();
  });

  it("says so when the role cannot view the overview", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view"] });
    renderWithRouter(<BrandOverviewPage />, { path: "/brand" });

    expect(
      await screen.findByRole("heading", { name: "You don't have access to this page" }),
    ).toBeInTheDocument();
  });
});
