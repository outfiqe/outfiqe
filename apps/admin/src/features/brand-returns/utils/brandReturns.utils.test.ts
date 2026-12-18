import { describe, expect, it } from "vitest";

import type { BrandReturn } from "../api/brandReturnsSchemas";
import {
  describeReturnLine,
  describeReturnStatus,
  isAwaitingBrandConfirmation,
} from "./brandReturns.utils";

const brandReturn = (overrides: Partial<BrandReturn> = {}): BrandReturn => ({
  id: "r-1",
  orderId: "order-1",
  source: "PARCEL_RETURNED",
  status: "DROPPED_OFF",
  createdAt: "2026-12-01T00:00:00.000Z",
  droppedOffAt: null,
  confirmedAt: null,
  isAutoConfirmed: false,
  lines: [],
  ...overrides,
});

describe("describeReturnLine", () => {
  it("names the product and the units that are fine and damaged", () => {
    expect(
      describeReturnLine({
        productName: "Linen shirt",
        sizeLabel: "M",
        resellableQty: 2,
        damagedQty: 1,
      }),
    ).toBe("Linen shirt · M · 2 fine · 1 damaged");
  });

  it("leaves out a count that is zero", () => {
    expect(
      describeReturnLine({
        productName: "Linen shirt",
        sizeLabel: "M",
        resellableQty: 0,
        damagedQty: 3,
      }),
    ).toBe("Linen shirt · M · 3 damaged");
  });
});

describe("describeReturnStatus", () => {
  it("uses the plain status wording", () => {
    expect(describeReturnStatus(brandReturn({ status: "AT_HUB" }))).toBe("At the Outfiqe hub");
  });

  it("says when Outfiqe confirmed the return on the brand's behalf", () => {
    expect(describeReturnStatus(brandReturn({ status: "CONFIRMED", isAutoConfirmed: true }))).toBe(
      "Received (confirmed automatically)",
    );
  });
});

describe("isAwaitingBrandConfirmation", () => {
  it("is true only once the rider has handed the items over", () => {
    expect(isAwaitingBrandConfirmation(brandReturn({ status: "DROPPED_OFF" }))).toBe(true);
    expect(isAwaitingBrandConfirmation(brandReturn({ status: "ON_ROUND" }))).toBe(false);
    expect(isAwaitingBrandConfirmation(brandReturn({ status: "CONFIRMED" }))).toBe(false);
  });
});
