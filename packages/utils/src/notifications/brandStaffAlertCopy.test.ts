import { describe, expect, it } from "vitest";

import {
  describeBrandStaffChange,
  describeStaffPriceDrop,
  isBrandStaffChangeKind,
} from "./brandStaffAlertCopy";

describe("isBrandStaffChangeKind", () => {
  it("accepts the known kinds and rejects anything else", () => {
    expect(isBrandStaffChangeKind("ROLE_CHANGED")).toBe(true);
    expect(isBrandStaffChangeKind("PROMOTED")).toBe(false);
    expect(isBrandStaffChangeKind(undefined)).toBe(false);
  });
});

describe("describeBrandStaffChange", () => {
  it("names the member who joined", () => {
    expect(
      describeBrandStaffChange({
        change: "JOINED",
        memberName: "Asha",
        actorName: "Asha",
        roleName: null,
      }),
    ).toBe("Asha joined your brand's staff");
  });

  it("names who reactivated and who was reactivated", () => {
    expect(
      describeBrandStaffChange({
        change: "REACTIVATED",
        memberName: "Asha",
        actorName: "Bikash",
        roleName: null,
      }),
    ).toBe("Bikash reactivated Asha's staff access");
  });

  it("names who deactivated and who was deactivated", () => {
    expect(
      describeBrandStaffChange({
        change: "DEACTIVATED",
        memberName: "Asha",
        actorName: "Bikash",
        roleName: null,
      }),
    ).toBe("Bikash deactivated Asha's staff access");
  });

  it("includes the new role on a role change", () => {
    expect(
      describeBrandStaffChange({
        change: "ROLE_CHANGED",
        memberName: "Asha",
        actorName: "Bikash",
        roleName: "Pricing",
      }),
    ).toBe("Bikash changed Asha's staff role to Pricing");
  });

  it("falls back to generic names and omits a missing role", () => {
    expect(
      describeBrandStaffChange({
        change: "ROLE_CHANGED",
        memberName: undefined,
        actorName: undefined,
        roleName: null,
      }),
    ).toBe("Someone changed A staff member's staff role");
  });
});

describe("describeStaffPriceDrop", () => {
  it("names the staff member, product and both prices", () => {
    expect(
      describeStaffPriceDrop({
        staffName: "Bikash",
        productName: "Linen Shirt",
        priceFrom: 5000,
        priceTo: 3000,
      }),
    ).toBe("Bikash lowered Linen Shirt from Rs. 5,000 to Rs. 3,000");
  });

  it("falls back when the snapshot is incomplete", () => {
    expect(
      describeStaffPriceDrop({
        staffName: undefined,
        productName: undefined,
        priceFrom: undefined,
        priceTo: undefined,
      }),
    ).toBe("A staff member lowered a product from its previous price to a lower price");
  });
});
