import type { OrderReceipt } from "@outfiqe/types";
import { mswServer } from "@test/integration/msw/server";
import { createQueryClientWrapper } from "@test/integration/queryClientWrapper";
import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { OrderReceiptView } from "./OrderReceiptView";

const receipt: OrderReceipt = {
  orderId: "order-1",
  orderNumber: "OF-1",
  placedAt: "2026-01-02T00:00:00.000Z",
  deliveredAt: null,
  fulfilmentStatus: "PLACED",
  currency: "NPR",
  buyer: {
    fullName: "Sample Buyer",
    phone: "9812345678",
    address: "Somewhere",
    city: "Kathmandu",
    landmark: null,
  },
  lines: [],
  amounts: {
    subtotal: 100,
    brandDiscountTotal: 0,
    platformDiscountTotal: 0,
    deliveryFee: 0,
    codFee: 0,
    total: 100,
    refundedAmount: 0,
  },
  payment: { method: "COD", status: "DUE" },
  sellers: [{ brandName: "Sample Brand", details: null }],
  platform: {},
};

describe("OrderReceiptView", () => {
  it("shows the receipt and says it is not a tax invoice", async () => {
    mswServer.use(
      http.get("/api/orders/order-1/receipt", () =>
        HttpResponse.json({ success: true, message: "Done.", data: receipt }),
      ),
    );
    render(<OrderReceiptView orderId="order-1" />, { wrapper: createQueryClientWrapper() });

    expect(await screen.findByText("This is a receipt, not a tax invoice.")).toBeInTheDocument();
    expect(screen.getByText("Sample Brand")).toBeInTheDocument();
  });

  it("offers a retry when the receipt cannot be loaded", async () => {
    mswServer.use(
      http.get("/api/orders/order-1/receipt", () => new HttpResponse(null, { status: 500 })),
    );
    render(<OrderReceiptView orderId="order-1" />, { wrapper: createQueryClientWrapper() });

    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
