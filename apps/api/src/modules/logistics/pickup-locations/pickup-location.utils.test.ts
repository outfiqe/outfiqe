import { describe, expect, it } from "vitest";

import type { PickupLocationRecord } from "./pickup-location.repository.js";
import { toPickupLocationActivityState } from "./pickup-location.utils.js";

const baseLocation: PickupLocationRecord = {
  id: "11111111-1111-1111-1111-111111111111",
  brandId: "22222222-2222-2222-2222-222222222222",
  label: "Studio",
  contactName: "Sita Sharma",
  contactPhoneE164: "+9779811111111",
  address: "Thamel Marg 4",
  landmark: "Next to the bakery",
  city: "Kathmandu",
  locationId: "33333333-3333-3333-3333-333333333333",
  countryCode: "NP",
  latitude: null,
  longitude: null,
  openingNote: "Weekdays 10 to 5",
  isDefault: true,
  isActive: true,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

describe("toPickupLocationActivityState", () => {
  it("keeps the editable address fields and leaves coordinates and flags out", () => {
    expect(toPickupLocationActivityState(baseLocation)).toEqual({
      label: "Studio",
      contactName: "Sita Sharma",
      contactPhone: "+9779811111111",
      address: "Thamel Marg 4",
      landmark: "Next to the bakery",
      city: "Kathmandu",
      locationId: "33333333-3333-3333-3333-333333333333",
      openingNote: "Weekdays 10 to 5",
    });
  });
});
