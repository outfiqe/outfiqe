import { describe, expect, it } from "vitest";

import {
  formatMapPin,
  parseMapPin,
  type PickupLocation,
  pickupLocationFormSchema,
  toPickupLocationFormValues,
  toPickupLocationRequestBody,
} from "./index";

const pickupLocation: PickupLocation = {
  id: "location-1",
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
};

const filledForm = {
  label: "Studio",
  contactName: "Asha Rai",
  contactPhone: "9800000000",
  address: "Baseni, Ward 5",
  place: { locationId: "place-1", label: "Godawari, Lalitpur" },
  landmark: "Temple gate",
  mapPin: "27.6766, 85.3132",
  openingNote: "Closed Saturdays",
};

const readFormMessages = (formValues: unknown) =>
  pickupLocationFormSchema.safeParse(formValues).error?.issues.map(({ message }) => message);

describe("map pin", () => {
  it("reads a pasted latitude and longitude, with or without extra spaces", () => {
    expect(parseMapPin("27.6766,85.3132")).toEqual({ latitude: 27.6766, longitude: 85.3132 });
    expect(parseMapPin(" 27.6766 , 85.3132 ")).toEqual({ latitude: 27.6766, longitude: 85.3132 });
  });

  it("rejects text that is not a pin", () => {
    expect(parseMapPin("Jhamsikhel")).toBeNull();
  });

  it("accepts the edges of the map and rejects anything past them", () => {
    expect(parseMapPin("90, 180")).toEqual({ latitude: 90, longitude: 180 });
    expect(parseMapPin("91, 10")).toBeNull();
    expect(parseMapPin("10, 181")).toBeNull();
  });

  it("is empty when the location has no pin", () => {
    expect(formatMapPin({ latitude: null, longitude: null })).toBe("");
  });
});

describe("pickupLocationFormSchema", () => {
  it("accepts a filled form", () => {
    expect(readFormMessages(filledForm)).toBeUndefined();
  });

  it("asks for a place when none is chosen or it was cleared", () => {
    expect(readFormMessages({ ...filledForm, place: undefined })).toEqual([
      "Choose where the pickup is",
    ]);
    expect(readFormMessages({ ...filledForm, place: null })).toEqual([
      "Choose where the pickup is",
    ]);
  });

  it("explains how to paste a map pin", () => {
    expect(readFormMessages({ ...filledForm, mapPin: "near the temple" })).toEqual([
      "Paste the pin as latitude, longitude, for example 27.6766, 85.3132",
    ]);
  });
});

describe("toPickupLocationFormValues", () => {
  it("starts empty for a new location", () => {
    expect(toPickupLocationFormValues(undefined)).toEqual({
      label: "",
      contactName: "",
      contactPhone: "",
      address: "",
      place: undefined,
      landmark: "",
      mapPin: "",
      openingNote: "",
    });
  });

  it("fills the form from a saved location", () => {
    expect(toPickupLocationFormValues(pickupLocation)).toEqual(filledForm);
  });

  it("asks for a place again on a location saved before places existed", () => {
    const savedWithoutPlace = { ...pickupLocation, locationId: null };
    expect(toPickupLocationFormValues(savedWithoutPlace).place).toBeUndefined();
  });

  it("shows empty optional fields when nothing was saved in them", () => {
    expect(
      toPickupLocationFormValues({ ...pickupLocation, landmark: null, openingNote: null }),
    ).toMatchObject({ landmark: "", openingNote: "" });
  });
});

describe("toPickupLocationRequestBody", () => {
  it("sends the chosen place and splits the pin", () => {
    expect(toPickupLocationRequestBody(filledForm)).toEqual({
      label: "Studio",
      contactName: "Asha Rai",
      contactPhone: "9800000000",
      address: "Baseni, Ward 5",
      landmark: "Temple gate",
      locationId: "place-1",
      latitude: 27.6766,
      longitude: 85.3132,
      openingNote: "Closed Saturdays",
    });
  });

  it("sends empty optional fields as null", () => {
    expect(
      toPickupLocationRequestBody({ ...filledForm, landmark: "", mapPin: "", openingNote: "" }),
    ).toMatchObject({ landmark: null, openingNote: null, latitude: null, longitude: null });
  });
});
