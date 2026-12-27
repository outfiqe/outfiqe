import { expectBlocked } from "@test/blockedControls";
import {
  API_BASE,
  mockBrandWorkspace,
  respondWithData,
  respondWithError,
} from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { BrandOrderDetailPage } from "./BrandOrderDetailPage";

const GROUP_URL = `${API_BASE}/orders/brand/fulfilment-groups/g-1`;

const detail = (overrides: Record<string, unknown> = {}) => ({
  id: "g-1",
  orderId: "11111111-aaaa-bbbb-cccc-222222222222",
  orderCreatedAt: "2026-12-01T00:00:00.000Z",
  status: "PLACED",
  fulfilmentMode: "OUTFIQE_LOGISTICS",
  pickupStatus: "AWAITING_BRAND",
  pickupCode: null,
  readyForPickupAt: null,
  carrier: null,
  trackingNumber: null,
  cancellationRequestedAt: null,
  cancellationReason: null,
  canReportUnavailable: true,
  items: [
    {
      id: "i-1",
      productId: "p-1",
      productName: "Linen shirt",
      imageUrl: null,
      sizeLabel: "M",
      qty: 2,
      refundedQty: 0,
      unitPrice: 2000,
      listUnitPrice: 2500,
    },
  ],
  shipTo: {
    fullName: "Asha Rai",
    phone: "9800000000",
    address: "Lakeside 4",
    city: "Pokhara",
    landmark: null,
  },
  payout: { grossAmount: 4000, platformFee: 400, gatewayFee: 40, netAmount: 3560 },
  shipToCity: "Pokhara",
  orderPaymentStatus: "PAID",
  orderFulfilmentSummary: "UNFULFILLED",
  ...overrides,
});

const serveDetail = (overrides: Record<string, unknown> = {}) => {
  mswServer.use(
    http.get(GROUP_URL, () => respondWithData(detail(overrides))),
    http.get(`${GROUP_URL}/unavailable-items`, () => respondWithData({ requests: [] })),
  );
};

const HANDLER = ["orders:view", "orders:handle"];

const renderDetail = () =>
  renderWithRouter(<BrandOrderDetailPage groupId="g-1" />, { path: "/brand/orders/g-1" });

describe("BrandOrderDetailPage", () => {
  it("shows the order, who it ships to and what to pack", async () => {
    mockBrandWorkspace({ permissionKeys: HANDLER });
    serveDetail();
    renderDetail();

    expect(await screen.findByRole("heading", { name: "Order #11111111" })).toBeInTheDocument();
    expect(screen.getByText("Asha Rai")).toBeInTheDocument();
    expect(screen.getByText(/Lakeside 4, Pokhara/)).toBeInTheDocument();
    expect(screen.getByText("M · Qty 2")).toBeInTheDocument();
  });

  it("links an item to its product only for a role that can view products", async () => {
    mockBrandWorkspace({ permissionKeys: [...HANDLER, "products:view"] });
    serveDetail();
    renderDetail();

    expect(await screen.findByRole("link", { name: /Linen shirt/ })).toHaveAttribute(
      "href",
      "/brand/products/p-1",
    );
  });

  it("leaves items unlinked for a role that cannot view products", async () => {
    mockBrandWorkspace({ permissionKeys: HANDLER });
    serveDetail();
    renderDetail();

    await screen.findByText("M · Qty 2");

    expect(screen.queryByRole("link", { name: /Linen shirt/ })).not.toBeInTheDocument();
  });

  it("shows a loading state while the order loads", async () => {
    mockBrandWorkspace({ permissionKeys: HANDLER });
    mswServer.use(http.get(GROUP_URL, () => delay("infinite")));
    renderDetail();

    expect(await screen.findByRole("status", { name: "Loading order" })).toBeInTheDocument();
  });

  it("shows an error banner when the order cannot be loaded", async () => {
    mockBrandWorkspace({ permissionKeys: HANDLER });
    mswServer.use(
      http.get(GROUP_URL, () =>
        HttpResponse.json({ success: false, message: "Order not found." }, { status: 404 }),
      ),
    );
    renderDetail();

    expect(await screen.findByText("Order not found.")).toBeInTheDocument();
  });

  it("marks the shipment ready for pickup", async () => {
    mockBrandWorkspace({ permissionKeys: HANDLER });
    serveDetail();
    const readyCalls: string[] = [];
    mswServer.use(
      http.post(`${API_BASE}/logistics/brand/pickups/g-1/ready`, () => {
        readyCalls.push("g-1");
        return respondWithData({
          fulfilmentGroupId: "g-1",
          pickupStatus: "READY_FOR_PICKUP",
          pickupCode: "AB12",
          readyForPickupAt: "2026-12-02T00:00:00.000Z",
        });
      }),
    );
    renderDetail();

    await userEvent.click(await screen.findByRole("button", { name: "Mark ready for pickup" }));

    await waitFor(() => expect(readyCalls).toEqual(["g-1"]));
  });

  it("says plainly that a person can't handle their own order", async () => {
    mockBrandWorkspace({ permissionKeys: HANDLER });
    serveDetail();
    mswServer.use(
      http.post(`${API_BASE}/logistics/brand/pickups/g-1/ready`, () =>
        respondWithError(
          "BRAND_SELF_DEALING",
          "You can't act on your own order, tag or offer through a brand.",
        ),
      ),
    );
    renderDetail();

    await userEvent.click(await screen.findByRole("button", { name: "Mark ready for pickup" }));

    expect(await screen.findByText("You can't handle your own order.")).toBeInTheDocument();
  });

  it("shows the pickup code once Outfiqe is collecting", async () => {
    mockBrandWorkspace({ permissionKeys: HANDLER });
    serveDetail({ pickupStatus: "READY_FOR_PICKUP", pickupCode: "AB12" });
    renderDetail();

    expect(await screen.findByText("AB12")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark ready for pickup" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Print pickup slip" })).toHaveAttribute(
      "href",
      "/brand/orders/g-1/pickup-slip",
    );
  });

  it("disables every action for a role that can only view orders", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view"] });
    serveDetail();
    renderDetail();

    await screen.findByRole("heading", { name: "Order #11111111" });

    expectBlocked("Mark ready for pickup");
    expectBlocked("Can't supply an item");
  });

  it("shows the payout only to a role that can view earnings", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view"] });
    serveDetail();
    renderDetail();
    await screen.findByRole("heading", { name: "Order #11111111" });
    expect(screen.queryByText("Payout for this shipment")).not.toBeInTheDocument();
  });

  it("shows the payout to a role that can view earnings", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view", "earnings:view"] });
    serveDetail();
    renderDetail();

    expect(await screen.findByText("Payout for this shipment")).toBeInTheDocument();
    expect(screen.getByText("Rs. 3,560")).toBeInTheDocument();
  });

  it("walks a brand-shipped parcel through its stages", async () => {
    mockBrandWorkspace({ permissionKeys: HANDLER });
    serveDetail({ fulfilmentMode: "BRAND_SHIPS", pickupStatus: null });
    const advances: unknown[] = [];
    mswServer.use(
      http.patch(GROUP_URL, async ({ request }) => {
        advances.push(await request.json());
        return respondWithData(detail({ fulfilmentMode: "BRAND_SHIPS", status: "PACKED" }));
      }),
    );
    renderDetail();

    await userEvent.click(await screen.findByRole("button", { name: "Mark packed" }));

    await waitFor(() => expect(advances).toEqual([{ status: "PACKED" }]));
  });

  it("asks for carrier and tracking number before marking shipped", async () => {
    mockBrandWorkspace({ permissionKeys: HANDLER });
    serveDetail({ fulfilmentMode: "BRAND_SHIPS", pickupStatus: null, status: "PACKED" });
    const advances: unknown[] = [];
    mswServer.use(
      http.patch(GROUP_URL, async ({ request }) => {
        advances.push(await request.json());
        return respondWithData(detail({ fulfilmentMode: "BRAND_SHIPS", status: "SHIPPED" }));
      }),
    );
    renderDetail();

    await userEvent.click(await screen.findByRole("button", { name: "Mark shipped" }));
    const submitButton = screen.getAllByRole("button", { name: "Mark shipped" }).at(-1);
    expect(submitButton).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Carrier"), "Pathao");
    await userEvent.type(screen.getByLabelText("Tracking number"), "PT-1");
    await userEvent.click(
      screen.getAllByRole("button", { name: "Mark shipped" }).at(-1) as HTMLElement,
    );

    await waitFor(() =>
      expect(advances).toEqual([{ status: "SHIPPED", carrier: "Pathao", trackingNumber: "PT-1" }]),
    );
  });

  it("reports items the brand can't supply", async () => {
    mockBrandWorkspace({ permissionKeys: HANDLER });
    serveDetail();
    const reports: unknown[] = [];
    mswServer.use(
      http.post(`${GROUP_URL}/unavailable-items`, async ({ request }) => {
        reports.push(await request.json());
        return respondWithData({ requests: [] });
      }),
    );
    renderDetail();

    await userEvent.click(await screen.findByRole("button", { name: "Can't supply an item" }));
    expect(screen.getByRole("button", { name: "Send to Outfiqe" })).toBeDisabled();
    await userEvent.selectOptions(screen.getByLabelText(/Linen shirt · M/), "1");
    await userEvent.type(screen.getByLabelText("What happened?"), "Damaged in storage");
    await userEvent.click(screen.getByRole("button", { name: "Send to Outfiqe" }));

    await waitFor(() =>
      expect(reports).toEqual([
        { lines: [{ orderItemId: "i-1", qty: 1 }], reason: "Damaged in storage" },
      ]),
    );
  });

  it("lists reports already sent to Outfiqe", async () => {
    mockBrandWorkspace({ permissionKeys: HANDLER });
    mswServer.use(
      http.get(GROUP_URL, () => respondWithData(detail())),
      http.get(`${GROUP_URL}/unavailable-items`, () =>
        respondWithData({
          requests: [
            {
              id: "r-1",
              orderItemId: "i-1",
              productName: "Linen shirt",
              sizeLabel: "M",
              qty: 1,
              reason: "Damaged",
              status: "PENDING",
              decisionNote: null,
              createdAt: "2026-12-02T00:00:00.000Z",
              decidedAt: null,
            },
          ],
        }),
      ),
    );
    renderDetail();

    expect(await screen.findByText("Waiting for Outfiqe")).toBeInTheDocument();
  });

  it("shows the cancellation request instead of actions", async () => {
    mockBrandWorkspace({ permissionKeys: HANDLER });
    serveDetail({
      cancellationRequestedAt: "2026-12-02T00:00:00.000Z",
      cancellationReason: "Out of stock",
    });
    renderDetail();

    expect(await screen.findByText(/Cancellation requested: Out of stock/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark ready for pickup" })).not.toBeInTheDocument();
  });

  it("requests a cancellation with a reason", async () => {
    mockBrandWorkspace({ permissionKeys: HANDLER });
    serveDetail();
    const requests: unknown[] = [];
    mswServer.use(
      http.post(`${GROUP_URL}/request-cancellation`, async ({ request }) => {
        requests.push(await request.json());
        return respondWithData({});
      }),
    );
    renderDetail();

    await userEvent.click(await screen.findByRole("button", { name: "Request cancellation" }));
    expect(screen.getByRole("button", { name: "Send request" })).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Reason"), "Sold out in store");
    await userEvent.click(screen.getByRole("button", { name: "Send request" }));

    await waitFor(() => expect(requests).toEqual([{ reason: "Sold out in store" }]));
  });

  it("explains when the person asking to cancel is the buyer", async () => {
    mockBrandWorkspace({ permissionKeys: HANDLER });
    serveDetail();
    mswServer.use(
      http.post(`${GROUP_URL}/request-cancellation`, () =>
        respondWithError("BRAND_SELF_DEALING", "You can't act on your own order."),
      ),
    );
    renderDetail();

    await userEvent.click(await screen.findByRole("button", { name: "Request cancellation" }));
    await userEvent.type(screen.getByLabelText("Reason"), "Sold out in store");
    await userEvent.click(screen.getByRole("button", { name: "Send request" }));

    expect(await screen.findByText("You can't handle your own order.")).toBeInTheDocument();
  });

  it("offers no cancellation request once the shipment is delivered", async () => {
    mockBrandWorkspace({ permissionKeys: HANDLER });
    serveDetail({ status: "DELIVERED", canReportUnavailable: false });
    renderDetail();

    await screen.findByRole("heading", { name: "Order #11111111" });

    expect(screen.queryByRole("button", { name: "Request cancellation" })).not.toBeInTheDocument();
  });

  it("disables the cancellation request for a role that can only view orders", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view"] });
    serveDetail();
    renderDetail();

    await screen.findByRole("heading", { name: "Order #11111111" });

    expectBlocked("Request cancellation");
  });

  it("tells the brand there is nothing more to do once a rider has collected the order", async () => {
    mockBrandWorkspace({ permissionKeys: HANDLER });
    serveDetail({ pickupStatus: "PICKED_UP" });
    renderDetail();

    expect(
      await screen.findByText("An Outfiqe rider has collected this order. Nothing more to do."),
    ).toBeInTheDocument();
  });
});
