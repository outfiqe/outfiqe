import {
  API_BASE,
  mockBrandWorkspace,
  respondWithData,
  respondWithError,
} from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http } from "msw";
import { describe, expect, it, vi } from "vitest";

import { PickupSlipPrintPage } from "./PickupSlipPrintPage";

const GROUP_URL = `${API_BASE}/orders/brand/fulfilment-groups/g-1`;
const VIEWER = ["orders:view"];

const detail = (overrides: Record<string, unknown> = {}) => ({
  id: "g-1",
  orderId: "11111111-aaaa-bbbb-cccc-222222222222",
  orderCreatedAt: "2026-12-01T00:00:00.000Z",
  status: "PACKED",
  fulfilmentMode: "OUTFIQE_LOGISTICS",
  pickupStatus: "READY_FOR_PICKUP",
  pickupCode: "7K2M9QAB",
  readyForPickupAt: "2026-12-02T00:00:00.000Z",
  carrier: null,
  trackingNumber: null,
  cancellationRequestedAt: null,
  cancellationReason: null,
  canReportUnavailable: false,
  items: [
    {
      id: "i-1",
      productId: "p-1",
      productName: "Linen shirt",
      imageUrl: null,
      sizeLabel: "M",
      qty: 3,
      refundedQty: 1,
      unitPrice: 2000,
      listUnitPrice: 2000,
    },
  ],
  shipTo: null,
  payout: { grossAmount: 4000, platformFee: 400, gatewayFee: 40, netAmount: 3560 },
  shipToCity: "Pokhara",
  orderPaymentStatus: "PAID",
  orderFulfilmentSummary: "UNFULFILLED",
  ...overrides,
});

const renderSlip = (overrides: Record<string, unknown> = {}) => {
  mockBrandWorkspace({ permissionKeys: VIEWER });
  mswServer.use(http.get(GROUP_URL, () => respondWithData(detail(overrides))));
  renderWithRouter(<PickupSlipPrintPage groupId="g-1" />, {
    path: "/brand/orders/g-1/pickup-slip",
  });
};

describe("PickupSlipPrintPage", () => {
  it("prints the code and only the units still being sent", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    renderSlip();

    expect(await screen.findByRole("img", { name: "Pickup code 7K2M9QAB" })).toBeInTheDocument();
    expect(screen.getByText("2 items in this bag")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Print" }));
    expect(print).toHaveBeenCalledOnce();
  });

  it("says an order the brand ships has no slip", async () => {
    renderSlip({ fulfilmentMode: "BRAND_SHIPS", pickupStatus: null, pickupCode: null });

    expect(await screen.findByText(/isn't collected by Outfiqe/)).toBeInTheDocument();
  });

  it("asks to mark the order ready before there is a code", async () => {
    renderSlip({ pickupStatus: "AWAITING_BRAND", pickupCode: null });

    expect(await screen.findByText(/Mark this order ready for pickup/)).toBeInTheDocument();
  });

  it("shows a loading state", async () => {
    mockBrandWorkspace({ permissionKeys: VIEWER });
    mswServer.use(http.get(GROUP_URL, () => delay("infinite")));
    renderWithRouter(<PickupSlipPrintPage groupId="g-1" />, {
      path: "/brand/orders/g-1/pickup-slip",
    });

    expect(await screen.findByRole("status", { name: "Loading pickup slip" })).toBeInTheDocument();
  });

  it("shows why the order couldn't be loaded", async () => {
    mockBrandWorkspace({ permissionKeys: VIEWER });
    mswServer.use(
      http.get(GROUP_URL, () => respondWithError("ORDER_NOT_FOUND", "Order not found.", 404)),
    );
    renderWithRouter(<PickupSlipPrintPage groupId="g-1" />, {
      path: "/brand/orders/g-1/pickup-slip",
    });

    expect(await screen.findByText("Order not found.")).toBeInTheDocument();
  });
});
