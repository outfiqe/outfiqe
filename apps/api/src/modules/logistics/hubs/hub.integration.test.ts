import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { redis } from "#redis/redis.client.js";
import { createAdminSessionWithPlatformPermissions } from "#test/integration/auth-helpers.js";
import { coverLocationsForPickup } from "#test/integration/hub-fixtures.js";
import { checkoutReadyLocationId } from "#test/integration/location-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

import { logisticsHubService } from "./hub.service.js";

const HUBS_PATH = "/api/logistics/admin/hubs";

const INDIA_MOBILE_NUMBER = "9876543210";

const hubBody = {
  name: "Kathmandu Hub",
  countryCode: "NP",
  address: "Teku Road",
  city: "Kathmandu",
  phone: "9812345678",
  timeZone: "Asia/Kathmandu",
  workingDays: [0, 1, 2, 3, 4, 5],
  openTime: "09:00",
  closeTime: "19:00",
  pickupRoundTimes: ["11:00", "15:00"],
  readyCutoffMinutes: 60,
  partnerCollectionTime: "17:30",
};

beforeEach(async () => {
  await redis.flushdb();
});

describe("logistics hub admin endpoints", () => {
  it("creates a hub with an international phone number and lists it", async () => {
    const { authHeader } = await createAdminSessionWithPlatformPermissions(
      "platform:logistics:manage",
    );

    const created = await request(testApp)
      .post(HUBS_PATH)
      .set("Authorization", authHeader)
      .send(hubBody);
    const listed = await request(testApp).get(HUBS_PATH).set("Authorization", authHeader);

    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ phone: "+9779812345678", isActive: true });
    expect(listed.body.data.hubs).toHaveLength(1);
  });

  it("refuses a phone number that isn't valid for the hub's country", async () => {
    const { authHeader } = await createAdminSessionWithPlatformPermissions(
      "platform:logistics:manage",
    );

    const response = await request(testApp)
      .post(HUBS_PATH)
      .set("Authorization", authHeader)
      .send({ ...hubBody, phone: "12345" });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("INVALID_PHONE");
  });

  it("refuses to move a hub with pickup coverage to another country", async () => {
    const { authHeader } = await createAdminSessionWithPlatformPermissions(
      "platform:logistics:manage",
    );
    const { body } = await request(testApp)
      .post(HUBS_PATH)
      .set("Authorization", authHeader)
      .send(hubBody);
    await coverLocationsForPickup(body.data.id, [await checkoutReadyLocationId()]);

    await expect(
      logisticsHubService.updateHub(body.data.id, {
        ...hubBody,
        countryCode: "IN",
        phone: INDIA_MOBILE_NUMBER,
        isActive: true,
      }),
    ).rejects.toMatchObject({ code: "HUB_HAS_PICKUP_ZONES", status: 409 });
  });

  it("updates a hub's schedule", async () => {
    const { authHeader } = await createAdminSessionWithPlatformPermissions(
      "platform:logistics:manage",
    );
    const { body } = await request(testApp)
      .post(HUBS_PATH)
      .set("Authorization", authHeader)
      .send(hubBody);

    const response = await request(testApp)
      .put(`${HUBS_PATH}/${body.data.id}`)
      .set("Authorization", authHeader)
      .send({ ...hubBody, pickupRoundTimes: ["10:30"], isActive: false });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ pickupRoundTimes: ["10:30"], isActive: false });
  });

  it("keeps the number of shelf spots when an update doesn't send it", async () => {
    const { authHeader } = await createAdminSessionWithPlatformPermissions(
      "platform:logistics:manage",
    );
    const created = await request(testApp)
      .post(HUBS_PATH)
      .set("Authorization", authHeader)
      .send(hubBody);
    const hubPath = `${HUBS_PATH}/${created.body.data.id}`;

    const counted = await request(testApp)
      .put(hubPath)
      .set("Authorization", authHeader)
      .send({ ...hubBody, shelfSpotCount: 12 });
    const updated = await request(testApp)
      .put(hubPath)
      .set("Authorization", authHeader)
      .send(hubBody);

    expect(created.body.data.shelfSpotCount).toBe(0);
    expect(counted.body.data.shelfSpotCount).toBe(12);
    expect(updated.body.data.shelfSpotCount).toBe(12);
  });

  it("returns 404 for a hub that doesn't exist", async () => {
    const { authHeader } = await createAdminSessionWithPlatformPermissions(
      "platform:logistics:manage",
    );

    const response = await request(testApp)
      .put(`${HUBS_PATH}/00000000-0000-4000-8000-000000000009`)
      .set("Authorization", authHeader)
      .send(hubBody);

    expect(response.status).toBe(404);
  });
});
