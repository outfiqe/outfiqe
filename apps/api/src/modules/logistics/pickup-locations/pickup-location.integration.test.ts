import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "#db/prisma.js";
import { BrandActivityAction } from "#generated/prisma/enums.js";
import { brandActivityRepository } from "#modules/brand-activity/brand-activity.repository.js";
import { redis } from "#redis/redis.client.js";
import { coverLocationsForPickup, createHub } from "#test/integration/hub-fixtures.js";
import {
  findSeededDistrict,
  findSeededMunicipality,
  setLocationDeliveryEnabled,
} from "#test/integration/location-fixtures.js";
import { createPurchasableProduct } from "#test/integration/order-fixtures.js";
import { createBrandOwnerSession } from "#test/integration/product-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const PICKUP_LOCATIONS_PATH = "/api/logistics/brand/pickup-locations";
const MAX_PICKUP_LOCATIONS_PER_BRAND = 10;

const locationBody = (overrides: Record<string, unknown> = {}) => ({
  label: "Studio",
  contactName: "Studio Manager",
  contactPhone: "9812345678",
  address: "Jhamsikhel Road",
  locationId: lalitpurLocationId,
  ...overrides,
});

const addLocation = (authHeader: string, overrides: Record<string, unknown> = {}) =>
  request(testApp)
    .post(PICKUP_LOCATIONS_PATH)
    .set("Authorization", authHeader)
    .send(locationBody(overrides));

const LALITPUR_LABEL = "Lalitpur";
const UNKNOWN_LOCATION_ID = "00000000-0000-4000-8000-000000000009";

let lalitpurLocationId = "";
let pokharaLocationId = "";

beforeEach(async () => {
  await redis.flushdb();
  lalitpurLocationId = (await findSeededMunicipality("Lalitpur", "Lalitpur")).id;
  pokharaLocationId = (await findSeededMunicipality("Pokhara", "Kaski")).id;
});

describe("brand pickup locations", () => {
  it("makes the first location the default and says when no hub covers it", async () => {
    const { authHeader } = await createBrandOwnerSession();

    const response = await addLocation(authHeader);

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      isDefault: true,
      contactPhone: "+9779812345678",
      countryCode: "NP",
      isCoveredByOutfiqePickup: false,
    });
  });

  it("saves a pickup place even where shopper delivery is switched off", async () => {
    const { authHeader } = await createBrandOwnerSession();
    await setLocationDeliveryEnabled(lalitpurLocationId, false);

    const response = await addLocation(authHeader);

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({ locationId: lalitpurLocationId });
  });

  it("stores the chosen place and its label as the city", async () => {
    const { authHeader } = await createBrandOwnerSession();

    const response = await addLocation(authHeader);

    expect(response.body.data).toMatchObject({
      locationId: lalitpurLocationId,
      city: LALITPUR_LABEL,
    });
    const stored = await prisma.brandPickupLocation.findUniqueOrThrow({
      where: { id: response.body.data.id },
    });
    expect(stored).toMatchObject({
      locationId: lalitpurLocationId,
      city: LALITPUR_LABEL,
    });
  });

  it("says the location is covered once a hub collects from its place", async () => {
    const { authHeader } = await createBrandOwnerSession();
    const hub = await createHub();
    await coverLocationsForPickup(hub.id, [lalitpurLocationId]);

    const response = await addLocation(authHeader);

    expect(response.body.data.isCoveredByOutfiqePickup).toBe(true);
  });

  it("says the location is covered when a hub collects from its whole district", async () => {
    const { authHeader } = await createBrandOwnerSession();
    const hub = await createHub();
    const district = await findSeededDistrict("Lalitpur");
    await coverLocationsForPickup(hub.id, [district.id]);

    const response = await addLocation(authHeader);

    expect(response.body.data.isCoveredByOutfiqePickup).toBe(true);
  });

  it("refuses a pickup place that isn't a municipality or area", async () => {
    const { authHeader } = await createBrandOwnerSession();
    const district = await findSeededDistrict("Lalitpur");

    const response = await addLocation(authHeader, { locationId: district.id });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("LOCATION_NOT_SELECTABLE");
  });

  it("refuses a pickup place that doesn't exist", async () => {
    const { authHeader } = await createBrandOwnerSession();

    const response = await addLocation(authHeader, { locationId: UNKNOWN_LOCATION_ID });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("LOCATION_NOT_SELECTABLE");
  });

  it("refuses moving a location to a place that isn't selectable", async () => {
    const { authHeader } = await createBrandOwnerSession();
    const created = await addLocation(authHeader);
    const district = await findSeededDistrict("Lalitpur");

    const response = await request(testApp)
      .put(`${PICKUP_LOCATIONS_PATH}/${created.body.data.id}`)
      .set("Authorization", authHeader)
      .send(locationBody({ locationId: district.id }));

    expect(response.status).toBe(422);
  });

  it("keeps the first location as the default when another is added", async () => {
    const { authHeader } = await createBrandOwnerSession();
    await addLocation(authHeader);

    const second = await addLocation(authHeader, { label: "Warehouse" });
    const listed = await request(testApp)
      .get(PICKUP_LOCATIONS_PATH)
      .set("Authorization", authHeader);

    expect(second.body.data.isDefault).toBe(false);
    expect(
      listed.body.data.pickupLocations.map((location: { label: string }) => location.label),
    ).toEqual(["Studio", "Warehouse"]);
  });

  it("moves the default to another location", async () => {
    const { authHeader, brandId } = await createBrandOwnerSession();
    await addLocation(authHeader);
    const second = await addLocation(authHeader, { label: "Warehouse" });

    const response = await request(testApp)
      .post(`${PICKUP_LOCATIONS_PATH}/${second.body.data.id}/default`)
      .set("Authorization", authHeader);

    expect(response.status).toBe(200);
    const defaults = await prisma.brandPickupLocation.findMany({
      where: { brandId, isDefault: true },
    });
    expect(defaults.map((location) => location.id)).toEqual([second.body.data.id]);
  });

  it("promotes the oldest remaining location when the default is removed", async () => {
    const { authHeader } = await createBrandOwnerSession();
    const first = await addLocation(authHeader);
    const second = await addLocation(authHeader, { label: "Warehouse" });

    await request(testApp)
      .delete(`${PICKUP_LOCATIONS_PATH}/${first.body.data.id}`)
      .set("Authorization", authHeader);
    const listed = await request(testApp)
      .get(PICKUP_LOCATIONS_PATH)
      .set("Authorization", authHeader);

    expect(listed.body.data.pickupLocations).toEqual([
      expect.objectContaining({ id: second.body.data.id, isDefault: true }),
    ]);
  });

  it("updates a location's details", async () => {
    const { authHeader } = await createBrandOwnerSession();
    const created = await addLocation(authHeader);

    const response = await request(testApp)
      .put(`${PICKUP_LOCATIONS_PATH}/${created.body.data.id}`)
      .set("Authorization", authHeader)
      .send(locationBody({ address: "Sanepa Chowk", latitude: 27.68, longitude: 85.31 }));

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      address: "Sanepa Chowk",
      latitude: 27.68,
      longitude: 85.31,
    });
  });

  it("hides another brand's location", async () => {
    const owner = await createBrandOwnerSession();
    const otherOwner = await createBrandOwnerSession();
    const created = await addLocation(owner.authHeader);

    const response = await request(testApp)
      .put(`${PICKUP_LOCATIONS_PATH}/${created.body.data.id}`)
      .set("Authorization", otherOwner.authHeader)
      .send(locationBody());

    expect(response.status).toBe(404);
  });

  it("refuses an invalid contact phone number", async () => {
    const { authHeader } = await createBrandOwnerSession();

    const response = await addLocation(authHeader, { contactPhone: "12345" });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("INVALID_PHONE");
  });

  it("refuses a map pin with only one coordinate", async () => {
    const { authHeader } = await createBrandOwnerSession();

    const response = await addLocation(authHeader, { latitude: 27.68 });

    expect(response.status).toBe(422);
  });

  it("caps how many pickup locations a brand can have", async () => {
    const { authHeader, brandId } = await createBrandOwnerSession();
    await prisma.brandPickupLocation.createMany({
      data: Array.from({ length: MAX_PICKUP_LOCATIONS_PER_BRAND }, (_, index) => ({
        brandId,
        label: `Location ${index}`,
        contactName: "Manager",
        contactPhoneE164: "+9779812345678",
        address: "Road",
        city: LALITPUR_LABEL,
        locationId: lalitpurLocationId,
        countryCode: "NP",
      })),
    });

    const response = await addLocation(authHeader);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("PICKUP_LOCATION_LIMIT_REACHED");
  });
});

describe("keeping the main pickup address inside a pickup area while products are listed", () => {
  const coverLalitpur = async () => {
    const hub = await createHub();
    await coverLocationsForPickup(hub.id, [lalitpurLocationId]);
  };

  const listProductForBrand = async (brandId: string) => {
    const { product } = await createPurchasableProduct(1000);
    await prisma.product.update({ where: { id: product.id }, data: { brandId } });
  };

  const prepareBrandWithCoveredDefault = async () => {
    await coverLalitpur();
    const session = await createBrandOwnerSession();
    const covered = await addLocation(session.authHeader);
    const uncovered = await addLocation(session.authHeader, {
      label: "Warehouse",
      locationId: pokharaLocationId,
    });
    await listProductForBrand(session.brandId);
    return { ...session, coveredId: covered.body.data.id, uncoveredId: uncovered.body.data.id };
  };

  it("refuses making a location outside every pickup area the main one", async () => {
    const { authHeader, uncoveredId } = await prepareBrandWithCoveredDefault();

    const response = await request(testApp)
      .post(`${PICKUP_LOCATIONS_PATH}/${uncoveredId}/default`)
      .set("Authorization", authHeader);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("PICKUP_ADDRESS_OUTSIDE_PICKUP_AREA");
  });

  it("refuses moving the main location outside every pickup area", async () => {
    const { authHeader, coveredId } = await prepareBrandWithCoveredDefault();

    const response = await request(testApp)
      .put(`${PICKUP_LOCATIONS_PATH}/${coveredId}`)
      .set("Authorization", authHeader)
      .send(locationBody({ locationId: pokharaLocationId }));

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("PICKUP_ADDRESS_OUTSIDE_PICKUP_AREA");
  });

  it("refuses removing the only main location inside a pickup area", async () => {
    const { authHeader, coveredId } = await prepareBrandWithCoveredDefault();

    const response = await request(testApp)
      .delete(`${PICKUP_LOCATIONS_PATH}/${coveredId}`)
      .set("Authorization", authHeader);

    expect(response.status).toBe(409);
    expect(
      await prisma.brandPickupLocation.findUniqueOrThrow({ where: { id: coveredId } }),
    ).toMatchObject({ isActive: true, isDefault: true });
  });

  it("promotes a covered location over an older uncovered one when the main one is removed", async () => {
    const { authHeader, coveredId, uncoveredId } = await prepareBrandWithCoveredDefault();
    const laterCovered = await addLocation(authHeader, { label: "Shop" });

    const response = await request(testApp)
      .delete(`${PICKUP_LOCATIONS_PATH}/${coveredId}`)
      .set("Authorization", authHeader);

    expect(response.status).toBe(200);
    const defaults = await prisma.brandPickupLocation.findMany({
      where: { id: { in: [uncoveredId, laterCovered.body.data.id] }, isDefault: true },
    });
    expect(defaults.map(({ id }) => id)).toEqual([laterCovered.body.data.id]);
  });

  it("lets a brand with no products list move its main location anywhere it delivers", async () => {
    await coverLalitpur();
    const { authHeader } = await createBrandOwnerSession();
    await addLocation(authHeader);
    const uncovered = await addLocation(authHeader, {
      label: "Warehouse",
      locationId: pokharaLocationId,
    });

    const response = await request(testApp)
      .post(`${PICKUP_LOCATIONS_PATH}/${uncovered.body.data.id}/default`)
      .set("Authorization", authHeader);

    expect(response.status).toBe(200);
  });
});

describe("brand activity for pickup locations", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const findEntries = (brandId: string, action: BrandActivityAction) =>
    prisma.brandActivityLog.findMany({ where: { brandId, action } });

  it("records a new location with its label, address and default flag", async () => {
    const { authHeader, brandId, userId } = await createBrandOwnerSession();

    const created = await addLocation(authHeader);

    const [entry] = await findEntries(brandId, BrandActivityAction.PICKUP_LOCATION_CREATED);
    expect(entry).toMatchObject({
      actorUserId: userId,
      targetId: created.body.data.id,
      changes: {
        label: { from: null, to: "Studio" },
        city: { from: null, to: LALITPUR_LABEL },
        address: { from: null, to: "Jhamsikhel Road" },
        isDefault: { from: null, to: true },
      },
    });
  });

  it("records only the fields an update changed", async () => {
    const { authHeader, brandId } = await createBrandOwnerSession();
    const created = await addLocation(authHeader);

    await request(testApp)
      .put(`${PICKUP_LOCATIONS_PATH}/${created.body.data.id}`)
      .set("Authorization", authHeader)
      .send(locationBody({ address: "Pulchowk Road" }));

    const [entry] = await findEntries(brandId, BrandActivityAction.PICKUP_LOCATION_UPDATED);
    expect(entry?.changes).toEqual({
      address: { from: "Jhamsikhel Road", to: "Pulchowk Road" },
    });
  });

  it("records nothing when an update changes nothing", async () => {
    const { authHeader, brandId } = await createBrandOwnerSession();
    const created = await addLocation(authHeader);

    await request(testApp)
      .put(`${PICKUP_LOCATIONS_PATH}/${created.body.data.id}`)
      .set("Authorization", authHeader)
      .send(locationBody());

    expect(await findEntries(brandId, BrandActivityAction.PICKUP_LOCATION_UPDATED)).toEqual([]);
  });

  it("records making a location the default", async () => {
    const { authHeader, brandId } = await createBrandOwnerSession();
    await addLocation(authHeader);
    const second = await addLocation(authHeader, { label: "Warehouse" });

    await request(testApp)
      .post(`${PICKUP_LOCATIONS_PATH}/${second.body.data.id}/default`)
      .set("Authorization", authHeader);

    const [entry] = await findEntries(brandId, BrandActivityAction.PICKUP_LOCATION_MADE_DEFAULT);
    expect(entry).toMatchObject({
      targetId: second.body.data.id,
      changes: { isDefault: { from: false, to: true } },
    });
  });

  it("records a removal with the label and the location promoted to default", async () => {
    const { authHeader, brandId } = await createBrandOwnerSession();
    const first = await addLocation(authHeader);
    const second = await addLocation(authHeader, { label: "Warehouse" });

    await request(testApp)
      .delete(`${PICKUP_LOCATIONS_PATH}/${first.body.data.id}`)
      .set("Authorization", authHeader);

    const [entry] = await findEntries(brandId, BrandActivityAction.PICKUP_LOCATION_REMOVED);
    expect(entry?.changes).toEqual({
      label: { from: "Studio", to: null },
      replacementDefaultLocationId: { from: null, to: second.body.data.id },
    });
  });

  it("leaves no location when its entry cannot be written", async () => {
    const { authHeader, brandId } = await createBrandOwnerSession();
    vi.spyOn(brandActivityRepository, "insert").mockRejectedValueOnce(new Error("log unavailable"));

    const response = await addLocation(authHeader);

    expect(response.status).toBe(500);
    expect(await prisma.brandPickupLocation.count({ where: { brandId } })).toBe(0);
  });
});
