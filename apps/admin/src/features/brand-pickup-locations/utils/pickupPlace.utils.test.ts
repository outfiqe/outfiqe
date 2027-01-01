import { describe, expect, it } from "vitest";

import { toPickupPlace, toSelectedLocations } from "./pickupPlace.utils";

describe("toPickupPlace", () => {
  it("keeps the place chosen last", () => {
    expect(
      toPickupPlace([
        { id: "a", label: "A" },
        { id: "b", label: "B" },
      ]),
    ).toEqual({ locationId: "b", label: "B" });
  });

  it("is empty when nothing is chosen", () => {
    expect(toPickupPlace([])).toBeNull();
  });
});

describe("toSelectedLocations", () => {
  it("shows the chosen place as the only selection", () => {
    expect(toSelectedLocations({ locationId: "a", label: "A" })).toEqual([{ id: "a", label: "A" }]);
  });

  it("shows nothing before a place is chosen", () => {
    expect(toSelectedLocations(undefined)).toEqual([]);
    expect(toSelectedLocations(null)).toEqual([]);
  });
});
