import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { buildProduct, buildReturn, platformComponents } from "../testing/brandDashboardFixtures";
import type { BrandOrderRowShipment, BrandSaleRowSale } from "./brandDashboard.types";
import { BrandDiscountRow } from "./BrandDiscountRow";
import { BrandOrderRow } from "./BrandOrderRow";
import { BrandReturnRow } from "./BrandReturnRow";
import { BrandSaleRow } from "./BrandSaleRow";

const shipment: BrandOrderRowShipment = {
  id: "g-1",
  orderId: "a1b2c3d4-0000-0000-0000-000000000000",
  orderCreatedAt: "2026-12-01T00:00:00.000Z",
  status: "PLACED",
  fulfilmentMode: "OUTFIQE_LOGISTICS",
  pickupStatus: "AWAITING_BRAND",
  itemCount: 2,
  totalQty: 3,
  firstItemProductName: "Linen shirt",
  firstItemImageUrl: "https://img.test/front.jpg",
  shipToCity: "Pokhara",
  trackingNumber: "TRK-9",
  cancellationRequestedAt: null,
};

const sale: BrandSaleRowSale = {
  id: "s-1",
  productName: "Linen shirt",
  imageUrl: null,
  grossAmount: 2000,
  platformFee: 200,
  netAmount: 1800,
  status: "AVAILABLE",
  platformFundedDiscountApplied: false,
  createdAt: "2026-12-01T00:00:00.000Z",
};

const saleDiscount = {
  discountType: "PERCENT" as const,
  percentBasisPoints: 2000,
  fixedAmount: null,
  endsAt: "2026-12-31T00:00:00.000Z",
};

describe("BrandOrderRow", () => {
  it("links the whole row to the order with its photo, stage and tracking number", () => {
    const { container } = render(
      <BrandOrderRow {...platformComponents} shipment={shipment} href="/orders/g-1" />,
    );

    const orderLink = screen.getByRole("link", { name: /Linen shirt \+ 1 more/ });
    expect(orderLink).toHaveAttribute("href", "/orders/g-1");
    expect(orderLink).toHaveTextContent("3 items · Ship to Pokhara");
    expect(orderLink).toHaveTextContent("#A1B2C3D4");
    expect(orderLink).toHaveTextContent("TRK-9");
    expect(orderLink).toHaveTextContent("To pack");
    expect(container.querySelector("img")).toHaveAttribute("src", "https://img.test/front.jpg");
  });

  it("flags a cancellation request", () => {
    render(
      <BrandOrderRow
        {...platformComponents}
        shipment={{ ...shipment, itemCount: 1, cancellationRequestedAt: "2026-12-02" }}
        href="/orders/g-1"
      />,
    );

    expect(screen.getByText("Linen shirt")).toBeInTheDocument();
    expect(screen.getByText("Cancellation requested")).toBeInTheDocument();
  });
});

describe("BrandDiscountRow", () => {
  it("shows a running sale and lets it be edited or removed", async () => {
    const editSale = vi.fn();
    const removeSale = vi.fn();
    render(
      <BrandDiscountRow
        {...platformComponents}
        product={buildProduct({ effectivePrice: 2000, activeDiscount: saleDiscount })}
        href="/products/p-1"
        onEditSale={editSale}
        onRemoveSale={removeSale}
      />,
    );

    expect(screen.getByText("20% off")).toBeInTheDocument();
    expect(screen.getByText("Rs. 2,000")).toBeInTheDocument();
    expect(screen.getByText(/^Until .*2026/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Edit sale for Linen shirt" }));
    await userEvent.click(screen.getByRole("button", { name: "Remove sale for Linen shirt" }));
    expect(editSale).toHaveBeenCalledOnce();
    expect(removeSale).toHaveBeenCalledOnce();
  });

  it("offers to start a sale when there is none", () => {
    render(
      <BrandDiscountRow
        {...platformComponents}
        product={buildProduct()}
        href="/products/p-1"
        onEditSale={vi.fn()}
        onRemoveSale={vi.fn()}
      />,
    );

    expect(screen.getByText("No sale")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start sale for Linen shirt" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Remove sale/ })).not.toBeInTheDocument();
  });
});

describe("BrandReturnRow", () => {
  it("lists every returned product and confirms receipt", async () => {
    const confirmReceived = vi.fn();
    render(
      <BrandReturnRow
        {...platformComponents}
        brandReturn={buildReturn({
          lines: [
            ...buildReturn().lines,
            ...buildReturn().lines.map((line) => ({
              ...line,
              productName: "Wool scarf",
              sizeLabel: "One size",
              damagedQty: 0,
            })),
          ],
        })}
        href="/orders/g-1"
        isConfirming={false}
        onConfirm={confirmReceived}
      />,
    );

    expect(screen.getByText("Linen shirt, Wool scarf")).toBeInTheDocument();
    expect(screen.getByText("Wool scarf · Size One size · 2 fine")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Confirm received" }));
    expect(confirmReceived).toHaveBeenCalledOnce();
  });

  it("is plain text without an order link and offers no confirmation before hand-over", () => {
    render(
      <BrandReturnRow
        {...platformComponents}
        brandReturn={buildReturn({ status: "AT_HUB", droppedOffAt: null })}
        isConfirming={false}
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText("At the Outfiqe hub")).toBeInTheDocument();
  });
});

describe("BrandSaleRow", () => {
  it("explains the money and any discount Outfiqe paid for", () => {
    render(
      <BrandSaleRow
        {...platformComponents}
        sale={{ ...sale, platformFundedDiscountApplied: true }}
        href="/orders/g-1"
      />,
    );

    expect(screen.getByRole("link")).toHaveTextContent("You earn Rs. 1,800");
    expect(screen.getByText(/Outfiqe paid for a discount/)).toBeInTheDocument();
    expect(screen.getByText("Available")).toBeInTheDocument();
  });
});
