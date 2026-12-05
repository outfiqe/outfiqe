import { describe, expect, it } from "vitest";

import { toCartLocationSelection } from "./toCartLocationSelection";

describe("toCartLocationSelection", () => {
  it("turns a bag with a chosen place into a picker selection", () => {
    expect(
      toCartLocationSelection({ locationId: "location-1", city: "Godawari, Lalitpur" }),
    ).toEqual({ locationId: "location-1", label: "Godawari, Lalitpur" });
  });

  it("returns nothing for a bag with no place yet", () => {
    expect(toCartLocationSelection({ locationId: null, city: null })).toBeNull();
  });
});
