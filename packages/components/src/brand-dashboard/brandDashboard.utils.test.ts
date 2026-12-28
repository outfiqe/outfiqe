import { describe, expect, it } from "vitest";

import {
  buildMapPinHref,
  buildTagRejection,
  describeDiscountSize,
  describeItemCount,
  describeReturnLine,
  describeReturnStatus,
  describeSaleBreakdown,
  describeShipmentStatus,
} from "./brandDashboard.utils";

describe("describeShipmentStatus", () => {
  it("follows the pickup stage for orders Outfiqe delivers", () => {
    expect(
      describeShipmentStatus({
        status: "PACKED",
        fulfilmentMode: "OUTFIQE_LOGISTICS",
        pickupStatus: "AT_HUB",
      }),
    ).toEqual({ label: "At Outfiqe hub", tone: "positive" });
  });

  it("falls back to the shipment status without a known pickup stage or for self-delivery", () => {
    const shippedLabel = { label: "Shipped", tone: "positive" };
    expect(
      describeShipmentStatus({
        status: "SHIPPED",
        fulfilmentMode: "OUTFIQE_LOGISTICS",
        pickupStatus: "SOMETHING_NEW",
      }),
    ).toEqual(shippedLabel);
    expect(
      describeShipmentStatus({
        status: "SHIPPED",
        fulfilmentMode: "SELF",
        pickupStatus: "AT_HUB",
      }),
    ).toEqual(shippedLabel);
  });
});

describe("describeDiscountSize", () => {
  it("names percent and fixed discounts", () => {
    expect(
      describeDiscountSize({
        discountType: "PERCENT",
        percentBasisPoints: 2000,
        fixedAmount: null,
        endsAt: null,
      }),
    ).toBe("20% off");
    expect(
      describeDiscountSize({
        discountType: "FIXED",
        percentBasisPoints: null,
        fixedAmount: 400,
        endsAt: null,
      }),
    ).toBe("Rs. 400 off");
  });
});

describe("return descriptions", () => {
  it("leaves out counts of zero", () => {
    expect(describeReturnLine({ sizeLabel: "M", resellableQty: 0, damagedQty: 1 })).toBe(
      "Size M · 1 damaged",
    );
  });

  it("says when Outfiqe confirmed for the brand", () => {
    expect(describeReturnStatus({ status: "CONFIRMED", isAutoConfirmed: true }).label).toBe(
      "Received (confirmed automatically)",
    );
    expect(describeReturnStatus({ status: "CONFIRMED", isAutoConfirmed: false })).toEqual({
      label: "Received",
      tone: "positive",
    });
    expect(describeReturnStatus({ status: "ON_ROUND", isAutoConfirmed: false }).label).toBe(
      "On its way to you",
    );
  });
});

describe("small formatters", () => {
  it("counts items in words", () => {
    expect([describeItemCount(1), describeItemCount(3)]).toEqual(["1 item", "3 items"]);
  });

  it("explains a sale", () => {
    expect(describeSaleBreakdown({ grossAmount: 2000, platformFee: 200, netAmount: 1800 })).toBe(
      "Sold for Rs. 2,000 · Outfiqe fee Rs. 200 · You earn Rs. 1,800",
    );
  });

  it("links to a map pin only when both coordinates are known", () => {
    expect(buildMapPinHref({ latitude: 27.6, longitude: 85.3 })).toBe(
      "https://www.google.com/maps/search/?api=1&query=27.6,85.3",
    );
    expect(buildMapPinHref({ latitude: 27.6, longitude: null })).toBeNull();
  });
});

describe("buildTagRejection", () => {
  it("needs a note only for the other reason", () => {
    expect(buildTagRejection("OTHER", "  ")).toBeNull();
    expect(buildTagRejection("OTHER", " Wrong item ")).toEqual({
      reason: "OTHER",
      note: "Wrong item",
    });
    expect(buildTagRejection("POLICY_VIOLATION", "")).toEqual({ reason: "POLICY_VIOLATION" });
  });
});
