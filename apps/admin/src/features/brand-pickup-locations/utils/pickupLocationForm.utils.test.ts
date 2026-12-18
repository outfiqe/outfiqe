import { describe, expect, it } from "vitest";

import type { PickupLocation } from "../api/pickupLocationsSchemas";
import {
  formatMapPin,
  googleMapsLinkFor,
  keepOnlyLatestLocation,
  parseMapPin,
  toPickupLocationFormValues,
  toPickupLocationRequestBody,
} from "./pickupLocationForm.utils";

const pickupLocation = (overrides: Partial<PickupLocation> = {}): PickupLocation => ({
  id: "loc-1",
  label: "Studio",
  contactName: "Asha Rai",
  contactPhone: "9800000000",
  address: "Baseni, Ward 5",
  landmark: "Temple gate",
  locationId: "place-1",
  city: "Godawari, Lalitpur",
  countryCode: "NP",
  latitude: 27.6766,
  longitude: 85.3132,
  openingNote: "Closed Saturdays",
  isDefault: true,
  isCoveredByOutfiqePickup: true,
  ...overrides,
});

describe("parseMapPin", () => {
  it("reads latitude and longitude from a pasted pin", () => {
    expect(parseMapPin("27.6766, 85.3132")).toEqual({ latitude: 27.6766, longitude: 85.3132 });
  });

  it("rejects text that is not a pin", () => {
    expect(parseMapPin("Kathmandu")).toBeNull();
  });

  it("rejects coordinates that are off the map", () => {
    expect(parseMapPin("91, 10")).toBeNull();
    expect(parseMapPin("10, 181")).toBeNull();
  });
});

describe("formatMapPin", () => {
  it("joins both coordinates", () => {
    expect(formatMapPin({ latitude: 27.6, longitude: 85.3 })).toBe("27.6, 85.3");
  });

  it("is empty when the location has no pin", () => {
    expect(formatMapPin({ latitude: null, longitude: null })).toBe("");
  });
});

describe("googleMapsLinkFor", () => {
  it("links to the pin on Google Maps", () => {
    expect(googleMapsLinkFor({ latitude: 27.6, longitude: 85.3 })).toBe(
      "https://www.google.com/maps/search/?api=1&query=27.6,85.3",
    );
  });
});

describe("keepOnlyLatestLocation", () => {
  it("keeps the place chosen last", () => {
    expect(
      keepOnlyLatestLocation([
        { id: "a", label: "A" },
        { id: "b", label: "B" },
      ]),
    ).toEqual([{ id: "b", label: "B" }]);
  });

  it("stays empty when nothing is chosen", () => {
    expect(keepOnlyLatestLocation([])).toEqual([]);
  });
});

describe("toPickupLocationFormValues", () => {
  it("starts empty when adding a location", () => {
    expect(toPickupLocationFormValues(undefined)).toEqual({
      label: "",
      contactName: "",
      contactPhone: "",
      address: "",
      locations: [],
      landmark: "",
      mapPin: "",
      openingNote: "",
    });
  });

  it("fills the form from a saved location", () => {
    expect(toPickupLocationFormValues(pickupLocation())).toMatchObject({
      label: "Studio",
      locations: [{ id: "place-1", label: "Godawari, Lalitpur" }],
      mapPin: "27.6766, 85.3132",
    });
  });
});

describe("toPickupLocationRequestBody", () => {
  it("sends the chosen place and a parsed pin", () => {
    expect(
      toPickupLocationRequestBody({
        ...toPickupLocationFormValues(pickupLocation()),
        mapPin: "27.5, 85.2",
      }),
    ).toEqual({
      label: "Studio",
      contactName: "Asha Rai",
      contactPhone: "9800000000",
      address: "Baseni, Ward 5",
      landmark: "Temple gate",
      locationId: "place-1",
      latitude: 27.5,
      longitude: 85.2,
      openingNote: "Closed Saturdays",
    });
  });

  it("sends null for the optional fields left empty", () => {
    expect(
      toPickupLocationRequestBody({
        ...toPickupLocationFormValues(pickupLocation()),
        landmark: "",
        mapPin: "",
        openingNote: "",
      }),
    ).toMatchObject({ landmark: null, openingNote: null, latitude: null, longitude: null });
  });
});
