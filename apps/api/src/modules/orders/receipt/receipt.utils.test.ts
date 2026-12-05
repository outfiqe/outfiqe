import { describe, expect, it } from "vitest";

import {
  BrandVerificationStatus,
  FulfilmentStatus,
  PaymentMethod,
  PaymentStatus,
} from "#generated/prisma/enums.js";

import type { ReceiptOrderRow } from "./receipt.repository.js";
import { toOrderReceipt } from "./receipt.utils.js";

const buildItem = (brandId: string): ReceiptOrderRow["items"][number] => ({
  qty: 2,
  refundedQty: 1,
  listUnitPrice: 600,
  unitPrice: 500,
  brandDiscountAmount: 100,
  platformDiscountAmount: 50,
  size: { label: "M" },
  product: {
    name: "Example Jacket",
    brandId,
    brand: {
      name: `Brand ${brandId}`,
      verification: {
        status: BrandVerificationStatus.SUBMITTED,
        legalName: "Example Business",
        registeredAddress: "Example Street",
        panNumber: "PAN-1",
        isVatRegistered: false,
        vatNumber: null,
        complaintContact: "complaints@example.com",
        returnTerms: "Example terms",
      },
    },
  },
});

const order: ReceiptOrderRow = {
  id: "cb34b663-ef6b-495a-bd6f-cafcbb243ecf",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  deliveredAt: null,
  fulfilmentStatus: FulfilmentStatus.PLACED,
  currency: "NPR",
  fullName: "Example Buyer",
  phone: "9800000000",
  address: "Example Street",
  city: "Kathmandu",
  landmark: null,
  paymentMethod: PaymentMethod.COD,
  paymentStatus: PaymentStatus.INITIATED,
  subtotal: 3_000,
  brandDiscountTotal: 600,
  platformDiscountTotal: 150,
  deliveryFee: 100,
  codFee: 20,
  total: 2_970,
  refundedAmount: 0,
  items: [buildItem("one"), buildItem("one"), buildItem("two")],
};

describe("toOrderReceipt", () => {
  it("prices each line after its discounts and lists each seller once", () => {
    const receipt = toOrderReceipt(order, { legalName: "Example Platform" });

    expect(receipt.orderNumber).toBe("#CB34B663");
    expect(receipt.lines[0]).toMatchObject({
      brandDiscount: 200,
      platformDiscount: 50,
      lineTotal: 950,
      cancelledQuantity: 1,
    });
    expect(receipt.sellers).toEqual([
      { brandName: "Brand one", details: null },
      { brandName: "Brand two", details: null },
    ]);
    expect(receipt.platform).toEqual({ legalName: "Example Platform" });
  });
});
