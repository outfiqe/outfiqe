import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import { LocationLevel } from "#generated/prisma/enums.js";
import { redis } from "#redis/redis.client.js";
import { createAdminSessionWithPlatformPermissions } from "#test/integration/auth-helpers.js";
import {
  createArea,
  findSeededDistrict,
  findSeededMunicipality,
} from "#test/integration/location-fixtures.js";
import {
  createDefaultDeliveryZone,
  priceLocationsInZone,
} from "#test/integration/order-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const zoneBody = {
  name: "Kathmandu Valley",
  cities: ["Kathmandu", "Lalitpur"],
  standardDeliveryFee: 100,
  freeDeliveryThreshold: 5000,
  codHandlingFee: 0,
};

beforeEach(async () => {
  await redis.flushdb();
});

describe("delivery zone delivery days and estimates", () => {
  it("stores delivery days and the country on a new zone", async () => {
    const { authHeader } =
      await createAdminSessionWithPlatformPermissions("platform:orders:manage");

    const response = await request(testApp)
      .post("/api/delivery-zones")
      .set("Authorization", authHeader)
      .send({ ...zoneBody, minDeliveryDays: 1, maxDeliveryDays: 2 });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      countryCode: "NP",
      minDeliveryDays: 1,
      maxDeliveryDays: 2,
    });
  });

  it("estimates a delivery window for a city in a zone with delivery days", async () => {
    const { authHeader } =
      await createAdminSessionWithPlatformPermissions("platform:orders:manage");
    await request(testApp)
      .post("/api/delivery-zones")
      .set("Authorization", authHeader)
      .send({ ...zoneBody, minDeliveryDays: 1, maxDeliveryDays: 2 });

    const response = await request(testApp)
      .get("/api/delivery-zones/estimate")
      .query({ city: "lalitpur" });

    expect(response.status).toBe(200);
    expect(response.body.data.estimate).toEqual({
      earliestDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      latestDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
    expect(response.body.data.estimate.latestDate >= response.body.data.estimate.earliestDate).toBe(
      true,
    );
  });

  it("has no estimate when the matching zone has no delivery days", async () => {
    await createDefaultDeliveryZone();

    const response = await request(testApp)
      .get("/api/delivery-zones/estimate")
      .query({ city: "Somewhere Far" });

    expect(response.status).toBe(200);
    expect(response.body.data.estimate).toBeNull();
  });

  it("still refuses the same city in two zones of one country", async () => {
    const { authHeader } =
      await createAdminSessionWithPlatformPermissions("platform:orders:manage");
    await request(testApp)
      .post("/api/delivery-zones")
      .set("Authorization", authHeader)
      .send(zoneBody);

    const response = await request(testApp)
      .post("/api/delivery-zones")
      .set("Authorization", authHeader)
      .send({ ...zoneBody, name: "Duplicate" });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("CITY_ALREADY_ASSIGNED");
  });
});

const UNKNOWN_LOCATION_ID = "6f1b1c0e-3c53-4d7e-9a25-0d4b5d2f9a11";

const createManagerAuthHeader = async () => {
  const { authHeader } = await createAdminSessionWithPlatformPermissions("platform:orders:manage");
  return authHeader;
};

const createZoneWithLocations = (authHeader: string, name: string, locationIds: string[]) =>
  request(testApp)
    .post("/api/delivery-zones")
    .set("Authorization", authHeader)
    .send({ ...zoneBody, name, cities: [], locationIds });

describe("pricing delivery zones by location", () => {
  it("creates a zone with locations and lists them with labels", async () => {
    const authHeader = await createManagerAuthHeader();
    const kathmandu = await findSeededMunicipality("Kathmandu", "Kathmandu");

    const response = await createZoneWithLocations(authHeader, "Valley", [kathmandu.id]);

    expect(response.status).toBe(201);
    expect(response.body.data.locations).toEqual([
      { id: kathmandu.id, level: LocationLevel.MUNICIPALITY, label: "Kathmandu, Kathmandu" },
    ]);
    const publicList = await request(testApp).get("/api/delivery-zones");
    expect(publicList.body.data[0].locations).toHaveLength(1);
  });

  it("replaces every location when an update sends locationIds", async () => {
    const authHeader = await createManagerAuthHeader();
    const kathmandu = await findSeededMunicipality("Kathmandu", "Kathmandu");
    const lalitpur = await findSeededMunicipality("Lalitpur", "Lalitpur");
    const created = await createZoneWithLocations(authHeader, "Valley", [kathmandu.id]);

    const response = await request(testApp)
      .patch(`/api/delivery-zones/${created.body.data.id}`)
      .set("Authorization", authHeader)
      .send({ locationIds: [lalitpur.id] });

    expect(response.status).toBe(200);
    expect(response.body.data.locations.map(({ id }: { id: string }) => id)).toEqual([lalitpur.id]);
  });

  it("keeps locations when an update leaves locationIds out", async () => {
    const authHeader = await createManagerAuthHeader();
    const kathmandu = await findSeededMunicipality("Kathmandu", "Kathmandu");
    const created = await createZoneWithLocations(authHeader, "Valley", [kathmandu.id]);

    const response = await request(testApp)
      .patch(`/api/delivery-zones/${created.body.data.id}`)
      .set("Authorization", authHeader)
      .send({ standardDeliveryFee: 250 });

    expect(response.body.data.locations).toHaveLength(1);
  });

  it("records the location ids in the change history", async () => {
    const authHeader = await createManagerAuthHeader();
    const kathmandu = await findSeededMunicipality("Kathmandu", "Kathmandu");
    const lalitpur = await findSeededMunicipality("Lalitpur", "Lalitpur");
    const created = await createZoneWithLocations(authHeader, "Valley", [kathmandu.id]);
    await request(testApp)
      .patch(`/api/delivery-zones/${created.body.data.id}`)
      .set("Authorization", authHeader)
      .send({ locationIds: [lalitpur.id] });

    const history = await request(testApp)
      .get("/api/delivery-zones/history")
      .set("Authorization", authHeader);

    expect(history.status).toBe(200);
    expect(history.body.data.items[0].oldValues.locationIds).toEqual([kathmandu.id]);
    expect(history.body.data.items[0].newValues.locationIds).toEqual([lalitpur.id]);
  });

  it("refuses a location that already belongs to another zone", async () => {
    const authHeader = await createManagerAuthHeader();
    const kathmandu = await findSeededMunicipality("Kathmandu", "Kathmandu");
    await createZoneWithLocations(authHeader, "Valley", [kathmandu.id]);

    const response = await createZoneWithLocations(authHeader, "Duplicate", [kathmandu.id]);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("LOCATION_ALREADY_PRICED");
  });

  it("refuses a location moved onto a second zone by an update", async () => {
    const authHeader = await createManagerAuthHeader();
    const kathmandu = await findSeededMunicipality("Kathmandu", "Kathmandu");
    await createZoneWithLocations(authHeader, "Valley", [kathmandu.id]);
    const other = await createZoneWithLocations(authHeader, "Other", []);

    const response = await request(testApp)
      .patch(`/api/delivery-zones/${other.body.data.id}`)
      .set("Authorization", authHeader)
      .send({ locationIds: [kathmandu.id] });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("LOCATION_ALREADY_PRICED");
  });

  it("refuses an unknown location", async () => {
    const authHeader = await createManagerAuthHeader();

    const response = await createZoneWithLocations(authHeader, "Valley", [UNKNOWN_LOCATION_ID]);

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("ZONE_LOCATION_NOT_PRICEABLE");
  });

  it("refuses an inactive location", async () => {
    const authHeader = await createManagerAuthHeader();
    const kathmandu = await findSeededMunicipality("Kathmandu", "Kathmandu");
    await prisma.location.update({ where: { id: kathmandu.id }, data: { isActive: false } });

    const response = await createZoneWithLocations(authHeader, "Valley", [kathmandu.id]);

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("ZONE_LOCATION_NOT_PRICEABLE");
  });

  it("refuses a location from another country", async () => {
    const authHeader = await createManagerAuthHeader();
    const foreignLocation = await prisma.location.create({
      data: {
        countryCode: "IN",
        level: LocationLevel.MUNICIPALITY,
        name: "Foreign Town",
        shortName: "Foreign Town",
        nameNormalized: "foreign town",
      },
    });

    const response = await createZoneWithLocations(authHeader, "Valley", [foreignLocation.id]);

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("ZONE_LOCATION_NOT_PRICEABLE");
    await prisma.location.delete({ where: { id: foreignLocation.id } });
  });
});

describe("GET /api/delivery-zones/quote", () => {
  const createPricedZone = async (locationIds: string[], overrides: Record<string, number>) => {
    const zone = await prisma.deliveryZone.create({
      data: {
        name: "Priced Zone",
        standardDeliveryFee: 150,
        freeDeliveryThreshold: 3000,
        codHandlingFee: 40,
        ...overrides,
      },
    });
    await priceLocationsInZone(zone.id, locationIds);
    return zone;
  };

  it("quotes an area at the rate of its municipality's zone", async () => {
    await createDefaultDeliveryZone();
    const kathmandu = await findSeededMunicipality("Kathmandu", "Kathmandu");
    const baneshwor = await createArea(kathmandu.id, "Baneshwor");
    const zone = await createPricedZone([kathmandu.id], { minDeliveryDays: 1, maxDeliveryDays: 2 });

    const response = await request(testApp)
      .get("/api/delivery-zones/quote")
      .query({ locationId: baneshwor.id, subtotal: 1000, paymentMethod: "COD" });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      zoneId: zone.id,
      zoneName: "Priced Zone",
      deliveryFee: 150,
      codHandlingFee: 40,
      freeDeliveryThreshold: 3000,
      estimatedDelivery: {
        from: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        by: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      },
    });
  });

  it("charges no cash-on-delivery fee for online payment and no delivery fee at the threshold", async () => {
    await createDefaultDeliveryZone();
    const kathmandu = await findSeededMunicipality("Kathmandu", "Kathmandu");
    await createPricedZone([kathmandu.id], {});

    const response = await request(testApp)
      .get("/api/delivery-zones/quote")
      .query({ locationId: kathmandu.id, subtotal: 3000, paymentMethod: "ESEWA" });

    expect(response.body.data).toMatchObject({ deliveryFee: 0, codHandlingFee: 0 });
    expect(response.body.data.estimatedDelivery).toBeNull();
  });

  it("lets a municipality's own zone beat its district's zone", async () => {
    await createDefaultDeliveryZone();
    const lalitpurDistrict = await findSeededDistrict("Lalitpur");
    const godawari = await findSeededMunicipality("Godawari", "Lalitpur");
    const lalitpur = await findSeededMunicipality("Lalitpur", "Lalitpur");
    await createPricedZone([lalitpurDistrict.id], { standardDeliveryFee: 300 });
    await createPricedZone([godawari.id], { standardDeliveryFee: 175 });

    const godawariQuote = await request(testApp)
      .get("/api/delivery-zones/quote")
      .query({ locationId: godawari.id, subtotal: 100 });
    const lalitpurQuote = await request(testApp)
      .get("/api/delivery-zones/quote")
      .query({ locationId: lalitpur.id, subtotal: 100 });

    expect(godawariQuote.body.data.deliveryFee).toBe(175);
    expect(lalitpurQuote.body.data.deliveryFee).toBe(300);
  });

  it("falls back to the default zone for an unpriced location", async () => {
    const defaultZone = await createDefaultDeliveryZone();
    const kathmandu = await findSeededMunicipality("Kathmandu", "Kathmandu");

    const response = await request(testApp)
      .get("/api/delivery-zones/quote")
      .query({ locationId: kathmandu.id, subtotal: 100 });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ zoneId: defaultZone.id, deliveryFee: 100 });
  });

  it("answers 404 for an unknown location and 422 for a bad subtotal", async () => {
    await createDefaultDeliveryZone();
    const kathmandu = await findSeededMunicipality("Kathmandu", "Kathmandu");

    const unknown = await request(testApp)
      .get("/api/delivery-zones/quote")
      .query({ locationId: UNKNOWN_LOCATION_ID, subtotal: 100 });
    const badSubtotal = await request(testApp)
      .get("/api/delivery-zones/quote")
      .query({ locationId: kathmandu.id, subtotal: -5 });

    expect(unknown.status).toBe(404);
    expect(badSubtotal.status).toBe(422);
  });
});
