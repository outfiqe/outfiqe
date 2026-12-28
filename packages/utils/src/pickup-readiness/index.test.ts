import { describe, expect, it } from "vitest";

import { hasCoveredMainPickupLocation } from "./index";

const coveredMain = { isDefault: true, isCoveredByOutfiqePickup: true };

describe("hasCoveredMainPickupLocation", () => {
  it("is ready when the main pickup location is in a pickup area", () => {
    expect(hasCoveredMainPickupLocation([coveredMain])).toBe(true);
  });

  it("isn't ready with no pickup location at all", () => {
    expect(hasCoveredMainPickupLocation([])).toBe(false);
  });

  it("isn't ready when only a location that isn't the main one is covered", () => {
    expect(
      hasCoveredMainPickupLocation([
        { isDefault: true, isCoveredByOutfiqePickup: false },
        { isDefault: false, isCoveredByOutfiqePickup: true },
      ]),
    ).toBe(false);
  });
});
