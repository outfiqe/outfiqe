import { describe, expect, it } from "vitest";

import { recordRequests } from "../testing/recordRequests";
import { createPickupLocationsApi, type PickupLocationRequestBody } from "./index";

const SAVED_LOCATION = {
  id: "location-1",
  label: "Studio",
  contactName: "Studio Manager",
  contactPhone: "9812345678",
  address: "Jhamsikhel Road",
  landmark: null,
  locationId: "place-1",
  city: "Lalitpur",
  countryCode: "NP",
  latitude: null,
  longitude: null,
  openingNote: null,
  isDefault: true,
  isCoveredByOutfiqePickup: true,
};

const REQUEST_BODY: PickupLocationRequestBody = {
  label: "Studio",
  contactName: "Studio Manager",
  contactPhone: "9812345678",
  address: "Jhamsikhel Road",
  landmark: null,
  locationId: "place-1",
  latitude: null,
  longitude: null,
  openingNote: null,
};

const LOCATIONS_URL = "/logistics/brand/pickup-locations";

describe("createPickupLocationsApi", () => {
  it("lists the brand's pickup locations", async () => {
    const { client, requests } = recordRequests({ pickupLocations: [SAVED_LOCATION] });

    await expect(createPickupLocationsApi(client).list()).resolves.toEqual([SAVED_LOCATION]);
    expect(requests[0]).toMatchObject({ method: "get", url: LOCATIONS_URL });
  });

  it("rejects a location it cannot understand", async () => {
    const { client } = recordRequests({ pickupLocations: [{ id: "location-1" }] });

    await expect(createPickupLocationsApi(client).list()).rejects.toThrow();
  });

  it("creates a location", async () => {
    const { client, requests } = recordRequests(SAVED_LOCATION);

    await expect(createPickupLocationsApi(client).create(REQUEST_BODY)).resolves.toEqual(
      SAVED_LOCATION,
    );
    expect(requests[0]).toMatchObject({ method: "post", url: LOCATIONS_URL, body: REQUEST_BODY });
  });

  it("updates, makes main and removes the chosen location", async () => {
    const { client, requests } = recordRequests(SAVED_LOCATION);
    const pickupLocationsApi = createPickupLocationsApi(client);

    await pickupLocationsApi.update("location-1", REQUEST_BODY);
    await pickupLocationsApi.makeDefault("location-1");
    await pickupLocationsApi.remove("location-1");

    expect(requests.map(({ method, url }) => `${method} ${url}`)).toEqual([
      `put ${LOCATIONS_URL}/location-1`,
      `post ${LOCATIONS_URL}/location-1/default`,
      `delete ${LOCATIONS_URL}/location-1`,
    ]);
  });
});
