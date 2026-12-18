import { describe, expect, it } from "vitest";

import type { PickupLocation } from "../api/pickupLocationSchemas";
import { hasCoveredMainPickupLocation } from "./pickupReadiness.utils";

const aPickupLocation = (overrides: Partial<PickupLocation> = {}): PickupLocation => ({
  id: "location-1",
  label: "Studio",
  contactName: "Studio Manager",
  contactPhone: "+9779812345678",
  address: "Jhamsikhel Road",
  landmark: null,
  locationId: "location-lalitpur",
  city: "Lalitpur",
  countryCode: "NP",
  latitude: null,
  longitude: null,
  openingNote: null,
  isDefault: true,
  isCoveredByOutfiqePickup: true,
  ...overrides,
});

describe("hasCoveredMainPickupLocation", () => {
  it("is ready when the main pickup location is in a pickup area", () => {
    expect(hasCoveredMainPickupLocation([aPickupLocation()])).toBe(true);
  });

  it("isn't ready with no pickup location at all", () => {
    expect(hasCoveredMainPickupLocation([])).toBe(false);
  });

  it("isn't ready when only a location that isn't the main one is covered", () => {
    expect(
      hasCoveredMainPickupLocation([
        aPickupLocation({ isCoveredByOutfiqePickup: false }),
        aPickupLocation({ id: "location-2", isDefault: false }),
      ]),
    ).toBe(false);
  });
});
