import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type {
  BrandShipmentDetail as BrandShipmentDetailData,
  BrandShipmentItem,
} from "../api/brandFulfilmentSchemas";
import { useAdvanceShipment } from "../hooks/useAdvanceShipment";
import { useBrandShipment } from "../hooks/useBrandShipment";
import { BrandShipmentDetail } from "./BrandShipmentDetail";

vi.mock("../hooks/useBrandShipment", () => ({ useBrandShipment: vi.fn() }));
vi.mock("../hooks/useAdvanceShipment", () => ({ useAdvanceShipment: vi.fn() }));
vi.mock("../../pickups/components/HubPickupPanel", () => ({
  HubPickupPanel: ({ pickupCode }: { pickupCode: string | null }) => (
    <section aria-label="Outfiqe pickup">{pickupCode}</section>
  ),
}));
vi.mock("./MarkShipmentShippedModal", () => ({
  MarkShipmentShippedModal: ({ open }: { open: boolean }) =>
    open ? <div role="dialog" aria-label="Mark as shipped" /> : null,
}));
vi.mock("./RequestShipmentCancellationModal", () => ({
  RequestShipmentCancellationModal: ({ open }: { open: boolean }) =>
    open ? <div role="dialog" aria-label="Request cancellation" /> : null,
}));
vi.mock("./UnavailableItemsPanel", () => ({
  UnavailableItemsPanel: ({ canReport }: { canReport: boolean }) => (
    <section aria-label="Items you can't supply">{canReport ? "can report" : "locked"}</section>
  ),
}));
vi.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

const mutateAsync = vi.fn().mockResolvedValue(undefined);

const buildIdleAdvanceMutation = (): ReturnType<typeof useAdvanceShipment> => ({
  context: undefined,
  data: undefined,
  error: null,
  failureCount: 0,
  failureReason: null,
  isPaused: false,
  status: "idle",
  variables: undefined,
  submittedAt: 0,
  isError: false,
  isIdle: true,
  isPending: false,
  isSuccess: false,
  mutate: vi.fn(),
  mutateAsync,
  reset: vi.fn(),
});

const linenShirt: BrandShipmentItem = {
  id: "item-1",
  productId: "p-1",
  productName: "Linen Shirt",
  imageUrl: null,
  sizeLabel: "M",
  qty: 2,
  refundedQty: 0,
  unitPrice: 800,
  listUnitPrice: 1000,
  brandDiscountAmount: 200,
  platformDiscountAmount: 0,
};

const buildShipment = (
  overrides: Partial<BrandShipmentDetailData> = {},
): BrandShipmentDetailData => ({
  id: "grp-1",
  orderId: "0123456789abcdef",
  orderCreatedAt: "2026-09-01T00:00:00.000Z",
  status: "PLACED",
  fulfilmentMode: "BRAND_SHIPS",
  pickupStatus: null,
  pickupCode: null,
  readyForPickupAt: null,
  pickedUpAt: null,
  carrier: null,
  trackingNumber: null,
  packedAt: null,
  shippedAt: null,
  deliveredAt: null,
  cancellationRequestedAt: null,
  cancellationReason: null,
  canReportUnavailable: false,
  items: [linenShirt],
  shipTo: {
    fullName: "Buyer Person",
    phone: "9812345678",
    address: "42 Delivery Road",
    city: "Kathmandu",
    landmark: null,
  },
  payout: { lines: [], grossAmount: 1600, platformFee: 160, gatewayFee: 0, netAmount: 1440 },
  shipToCity: "Kathmandu",
  orderPaymentStatus: "DUE",
  orderFulfilmentSummary: "UNFULFILLED",
  ...overrides,
});

const mockShipment = (value: Partial<ReturnType<typeof useBrandShipment>>) => {
  vi.mocked(useBrandShipment).mockReturnValue({
    data: buildShipment(),
    isPending: false,
    isError: false,
    ...value,
  } as ReturnType<typeof useBrandShipment>);
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useAdvanceShipment).mockReturnValue(buildIdleAdvanceMutation());
  mockShipment({});
});

describe("BrandShipmentDetail", () => {
  it("shows the buyer contact, items, payout and a Mark packed action for a placed shipment", () => {
    render(<BrandShipmentDetail groupId="grp-1" />);

    expect(screen.getByRole("heading", { name: /Order #01234567/ })).toBeInTheDocument();
    expect(screen.getByText("Buyer Person")).toBeInTheDocument();
    expect(screen.getByText("9812345678")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Linen Shirt/ })).toHaveAttribute(
      "href",
      "/products/p-1",
    );
    expect(screen.getByText("Rs. 1,440")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mark packed" })).toBeInTheDocument();
  });

  it("tells the brand how many units to send when the shopper cancelled some", () => {
    mockShipment({ data: buildShipment({ items: [{ ...linenShirt, refundedQty: 1 }] }) });

    render(<BrandShipmentDetail groupId="grp-1" />);

    expect(screen.getByText("M · Send 1 of 2 · 1 cancelled")).toBeInTheDocument();
  });

  it("tells the brand not to send an item whose every unit was cancelled", () => {
    mockShipment({ data: buildShipment({ items: [{ ...linenShirt, refundedQty: 2 }] }) });

    render(<BrandShipmentDetail groupId="grp-1" />);

    expect(screen.getByText("M · Qty 2 · Cancelled, don't send it")).toBeInTheDocument();
  });

  it("explains that refunded items are left out of the payout", () => {
    mockShipment({
      data: buildShipment({
        payout: {
          lines: [
            {
              orderItemId: "item-1",
              grossAmount: 1600,
              platformFee: 160,
              gatewayFee: 0,
              netAmount: 1440,
              status: "VOIDED",
            },
          ],
          grossAmount: 0,
          platformFee: 0,
          gatewayFee: 0,
          netAmount: 0,
        },
      }),
    });

    render(<BrandShipmentDetail groupId="grp-1" />);

    expect(screen.getByText(/Cancelled and refunded items aren.t paid out/)).toBeInTheDocument();
  });

  it("calls the advance mutation when Mark packed is pressed", () => {
    render(<BrandShipmentDetail groupId="grp-1" />);

    fireEvent.click(screen.getByRole("button", { name: "Mark packed" }));

    expect(mutateAsync).toHaveBeenCalledWith({ status: "PACKED" });
  });

  it("opens the shipped modal instead of mutating directly for a packed shipment", () => {
    mockShipment({ data: buildShipment({ status: "PACKED" }) });
    render(<BrandShipmentDetail groupId="grp-1" />);

    fireEvent.click(screen.getByRole("button", { name: "Mark shipped" }));

    expect(screen.getByRole("dialog", { name: "Mark as shipped" })).toBeInTheDocument();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("hides fulfilment actions once a cancellation has been requested", () => {
    mockShipment({
      data: buildShipment({
        status: "PACKED",
        cancellationRequestedAt: "2026-09-02T00:00:00.000Z",
        cancellationReason: "Sold out in store",
      }),
    });
    render(<BrandShipmentDetail groupId="grp-1" />);

    expect(screen.getByText(/Cancellation requested — Sold out in store/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Mark/ })).not.toBeInTheDocument();
  });

  it.each(["CANCELLED", "DELIVERED"] as const)(
    "never shows the reviewing banner on a %s shipment that still carries a request",
    (status) => {
      mockShipment({
        data: buildShipment({
          status,
          cancellationRequestedAt: "2026-09-02T00:00:00.000Z",
          cancellationReason: "Sold out in store",
        }),
      });
      render(<BrandShipmentDetail groupId="grp-1" />);

      expect(screen.queryByText(/Cancellation requested/)).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /Mark|Request cancellation/ }),
      ).not.toBeInTheDocument();
    },
  );

  it("brings the fulfilment actions back once the request has been declined", () => {
    mockShipment({ data: buildShipment({ status: "PACKED", cancellationRequestedAt: null }) });
    render(<BrandShipmentDetail groupId="grp-1" />);

    expect(screen.queryByText(/Cancellation requested/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Mark shipped/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Request cancellation" })).toBeInTheDocument();
  });

  it("hands an Outfiqe-delivered order to the pickup panel and hides the customer", () => {
    mockShipment({
      data: buildShipment({
        fulfilmentMode: "OUTFIQE_LOGISTICS",
        pickupStatus: "READY_FOR_PICKUP",
        pickupCode: "7K2M9QAB",
        shipTo: null,
      }),
    });
    render(<BrandShipmentDetail groupId="grp-1" />);

    expect(screen.getByRole("region", { name: "Outfiqe pickup" })).toHaveTextContent("7K2M9QAB");
    expect(screen.queryByRole("button", { name: "Mark packed" })).not.toBeInTheDocument();
    expect(screen.queryByText("Buyer Person")).not.toBeInTheDocument();
    expect(screen.getByText("Ready for pickup")).toBeInTheDocument();
  });

  it("shows an error banner when the shipment fails to load", () => {
    mockShipment({ data: undefined, isError: true });
    render(<BrandShipmentDetail groupId="grp-1" />);

    expect(screen.getByText(/couldn.t load this shipment/i)).toBeInTheDocument();
  });
});
