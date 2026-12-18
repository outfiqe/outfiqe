import request from "supertest";
import { describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { UserRole } from "#generated/prisma/enums.js";
import { createAdminSessionWithPlatformPermissions } from "#test/integration/auth-helpers.js";
import {
  findSeededDistrict,
  findSeededMunicipality,
  setLocationDeliveryEnabled,
} from "#test/integration/location-fixtures.js";
import { authHeaderFor, createBuyer } from "#test/integration/order-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

import { locationService } from "./location.service.js";

const KATHMANDU_DISTRICT = "Kathmandu";
const LALITPUR_DISTRICT = "Lalitpur";
const VALID_ADDRESS_BODY = {
  label: "Home",
  fullName: "Sabin Shrestha",
  phone: "9812345678",
  address: "Baluwatar, Ward 4",
};

type CityRow = {
  id: string;
  shortName: string;
  label: string;
  districtName: string | null;
  isDeliverable: boolean;
};

const findBagmatiProvinceId = async () => {
  const { parentId } = await findSeededDistrict(KATHMANDU_DISTRICT);
  if (parentId === null) throw new Error("Kathmandu district has no province");
  return parentId;
};

const listCities = async (provinceId: string) => {
  const response = await request(testApp).get("/api/locations/cities").query({ provinceId });
  expect(response.status).toBe(HTTP_STATUS.OK);
  const cities: CityRow[] = response.body.data.cities;
  return cities;
};

const switchDelivery = async (locationId: string, isDeliveryEnabled: boolean) => {
  const { authHeader } = await createAdminSessionWithPlatformPermissions("platform:orders:manage");
  return request(testApp)
    .patch(`/api/locations/${locationId}`)
    .set("Authorization", authHeader)
    .send({ isDeliveryEnabled });
};

describe("PATCH /api/locations/:id delivery switch", () => {
  it("lets staff turn delivery off for a province", async () => {
    const provinceId = await findBagmatiProvinceId();

    const response = await switchDelivery(provinceId, false);

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(await locationService.isDeliverable(provinceId)).toBe(false);
  });

  it("lets staff turn delivery off for a seeded municipality and back on", async () => {
    const lalitpur = await findSeededMunicipality("Lalitpur", LALITPUR_DISTRICT);

    await switchDelivery(lalitpur.id, false);
    expect(await locationService.isDeliverable(lalitpur.id)).toBe(false);

    await switchDelivery(lalitpur.id, true);
    expect(await locationService.isDeliverable(lalitpur.id)).toBe(true);
  });

  it("still refuses to rename a seeded location", async () => {
    const lalitpur = await findSeededMunicipality("Lalitpur", LALITPUR_DISTRICT);
    const { authHeader } =
      await createAdminSessionWithPlatformPermissions("platform:orders:manage");

    const response = await request(testApp)
      .patch(`/api/locations/${lalitpur.id}`)
      .set("Authorization", authHeader)
      .send({ name: "Renamed", isDeliveryEnabled: false });

    expect(response.status).toBe(HTTP_STATUS.CONFLICT);
    expect(response.body.code).toBe("SEEDED_LOCATION_READ_ONLY");
  });

  it("refuses an anonymous visitor", async () => {
    const provinceId = await findBagmatiProvinceId();

    const response = await request(testApp)
      .patch(`/api/locations/${provinceId}`)
      .send({ isDeliveryEnabled: false });

    expect(response.status).toBe(HTTP_STATUS.UNAUTHORIZED);
  });

  it("refuses a shopper", async () => {
    const provinceId = await findBagmatiProvinceId();
    const buyer = await createBuyer();

    const response = await request(testApp)
      .patch(`/api/locations/${provinceId}`)
      .set("Authorization", authHeaderFor(buyer.id, UserRole.CUSTOMER))
      .send({ isDeliveryEnabled: false });

    expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
  });
});

describe("GET /api/locations/cities", () => {
  it("lists a province's municipalities by short name with their district", async () => {
    const provinceId = await findBagmatiProvinceId();

    const cities = await listCities(provinceId);

    const kathmandu = cities.find(({ shortName }) => shortName === "Kathmandu");
    expect(kathmandu).toMatchObject({
      label: "Kathmandu",
      districtName: "Kathmandu",
      isDeliverable: true,
    });
  });

  it("marks every city undeliverable when its province is switched off", async () => {
    const provinceId = await findBagmatiProvinceId();
    await setLocationDeliveryEnabled(provinceId, false);

    const cities = await listCities(provinceId);

    expect(cities.length).toBeGreaterThan(0);
    expect(cities.every(({ isDeliverable }) => !isDeliverable)).toBe(true);
  });

  it("marks only the switched-off city undeliverable", async () => {
    const provinceId = await findBagmatiProvinceId();
    const lalitpur = await findSeededMunicipality("Lalitpur", LALITPUR_DISTRICT);
    await setLocationDeliveryEnabled(lalitpur.id, false);

    const cities = await listCities(provinceId);

    const undeliverableIds = cities
      .filter(({ isDeliverable }) => !isDeliverable)
      .map(({ id }) => id);
    expect(undeliverableIds).toEqual([lalitpur.id]);
  });

  it("rejects a request without a province id", async () => {
    const response = await request(testApp).get("/api/locations/cities");

    expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
  });
});

describe("location listings and the delivery switch", () => {
  it("reports isDeliverable per province", async () => {
    const provinceId = await findBagmatiProvinceId();
    await setLocationDeliveryEnabled(provinceId, false);

    const response = await request(testApp).get("/api/locations");

    const provinces: { id: string; isDeliverable: boolean }[] = response.body.data.locations;
    expect(provinces.find(({ id }) => id === provinceId)?.isDeliverable).toBe(false);
    expect(provinces.filter(({ isDeliverable }) => isDeliverable)).toHaveLength(
      provinces.length - 1,
    );
  });

  it("shows staff both the own switch and the effective state of a child", async () => {
    const { authHeader } =
      await createAdminSessionWithPlatformPermissions("platform:orders:manage");
    const district = await findSeededDistrict(LALITPUR_DISTRICT);
    const lalitpur = await findSeededMunicipality("Lalitpur", LALITPUR_DISTRICT);
    await setLocationDeliveryEnabled(lalitpur.id, false);

    const response = await request(testApp)
      .get("/api/locations/manage")
      .query({ parentId: district.id })
      .set("Authorization", authHeader);

    const children: { id: string; isDeliveryEnabled: boolean; isDeliverable: boolean }[] =
      response.body.data.locations;
    expect(children.find(({ id }) => id === lalitpur.id)).toMatchObject({
      isDeliveryEnabled: false,
      isDeliverable: false,
    });
  });
});

describe("delivery switch enforcement", () => {
  it("refuses to save an address in a city with delivery off", async () => {
    const kathmandu = await findSeededMunicipality("Kathmandu", KATHMANDU_DISTRICT);
    await setLocationDeliveryEnabled(kathmandu.id, false);
    const buyer = await createBuyer();

    const response = await request(testApp)
      .post("/api/addresses")
      .set("Authorization", authHeaderFor(buyer.id, UserRole.CUSTOMER))
      .send({ ...VALID_ADDRESS_BODY, locationId: kathmandu.id });

    expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(response.body.code).toBe("LOCATION_NOT_DELIVERABLE");
    expect(response.body.message).toBe("We don't deliver to Kathmandu yet.");
  });

  it("refuses to save an address when the whole province is off", async () => {
    const kathmandu = await findSeededMunicipality("Kathmandu", KATHMANDU_DISTRICT);
    await setLocationDeliveryEnabled(await findBagmatiProvinceId(), false);
    const buyer = await createBuyer();

    const response = await request(testApp)
      .post("/api/addresses")
      .set("Authorization", authHeaderFor(buyer.id, UserRole.CUSTOMER))
      .send({ ...VALID_ADDRESS_BODY, locationId: kathmandu.id });

    expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(response.body.code).toBe("LOCATION_NOT_DELIVERABLE");
  });

  it("reports a disabled city as not served from the checkout coverage check", async () => {
    const kathmandu = await findSeededMunicipality("Kathmandu", KATHMANDU_DISTRICT);
    await setLocationDeliveryEnabled(kathmandu.id, false);
    const buyer = await createBuyer();

    const response = await request(testApp)
      .get("/api/orders/checkout/delivery-coverage")
      .query({ locationId: kathmandu.id })
      .set("Authorization", authHeaderFor(buyer.id, UserRole.CUSTOMER));

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data).toMatchObject({
      canDeliver: false,
      isAreaServed: false,
      quote: null,
    });
  });
});
