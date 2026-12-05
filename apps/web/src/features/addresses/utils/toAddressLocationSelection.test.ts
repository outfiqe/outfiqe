import { describe, expect, it } from "vitest";

import { toAddressLocationSelection } from "./toAddressLocationSelection";

describe("toAddressLocationSelection", () => {
  it("uses the saved place label as the picker's selection", () => {
    expect(
      toAddressLocationSelection({ locationId: "location-1", city: "Godawari, Lalitpur" }),
    ).toEqual({ locationId: "location-1", label: "Godawari, Lalitpur" });
  });

  it("returns nothing for an older address saved without a place", () => {
    expect(toAddressLocationSelection({ locationId: null, city: "Lalitpur" })).toBeNull();
  });
});
