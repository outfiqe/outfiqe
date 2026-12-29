import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { ShipmentStatus } from "#generated/prisma/enums.js";
import { redis } from "#redis/redis.client.js";
import {
  createAdminSessionWithPlatformPermissions,
  createRoleLimitedStaffSession,
} from "#test/integration/auth-helpers.js";
import { UNRELATED_PLATFORM_PERMISSION_KEY } from "#test/integration/crm-fixtures.js";
import { createHubOrder, packGroupsIntoParcel } from "#test/integration/logistics-fixtures.js";
import { createOrder } from "#test/integration/order-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const SHIPMENTS_PATH = "/api/logistics/hub/shipments";
const COUNTS_PATH = `${SHIPMENTS_PATH}/counts`;

type ParcelDetails = { trackingCode: string; recipientName: string; status?: ShipmentStatus };

const labelParcel = async (
  shipment: { id: string; orderId: string },
  { trackingCode, recipientName, status = ShipmentStatus.PACKED }: ParcelDetails,
) => {
  await prisma.order.update({
    where: { id: shipment.orderId },
    data: { fullName: recipientName },
  });
  return prisma.shipment.update({ where: { id: shipment.id }, data: { trackingCode, status } });
};

const seedHubParcels = async () => {
  const { hub, buyer, order, hubGroupIds } = await createHubOrder();
  const firstShipment = await packGroupsIntoParcel(order.id, hub.id, hubGroupIds);
  const asha = await labelParcel(firstShipment, {
    trackingCode: "OFQ7K2M9QAB",
    recipientName: "Asha Rai",
  });
  const secondOrder = await createOrder(buyer.id);
  await labelParcel(await packGroupsIntoParcel(secondOrder.id, hub.id, []), {
    trackingCode: "OFQ3H8N4WXY",
    recipientName: "Bikash Rai",
    status: ShipmentStatus.IN_TRANSIT,
  });

  const elsewhere = await createHubOrder();
  await labelParcel(
    await packGroupsIntoParcel(elsewhere.order.id, elsewhere.hub.id, elsewhere.hubGroupIds),
    { trackingCode: "OFQ5T6V7ZAB", recipientName: "Chandra Rai" },
  );

  return { hubId: hub.id, asha };
};

const createReader = () => createAdminSessionWithPlatformPermissions("platform:logistics:read");

const getAs = (authHeader: string, path: string, query: Record<string, string>) =>
  request(testApp).get(path).query(query).set("Authorization", authHeader);

beforeEach(async () => {
  await redis.flushdb();
});

describe("hub parcel search and counts", () => {
  it("finds a parcel by parcel code, order reference or recipient within its queue", async () => {
    const { hubId, asha } = await seedHubParcels();
    const { authHeader } = await createReader();
    const searches = ["ofq-7k2m-9qab", `#${asha.orderId.slice(0, 8).toUpperCase()}`, "asha"];

    for (const q of searches) {
      const response = await getAs(authHeader, SHIPMENTS_PATH, { hubId, q });

      expect(response.body.data.items).toEqual([expect.objectContaining({ shipmentId: asha.id })]);
    }
    const otherQueue = await getAs(authHeader, SHIPMENTS_PATH, {
      hubId,
      q: "asha",
      queue: "WITH_PARTNER",
    });
    expect(otherQueue.body.data.items).toEqual([]);
  });

  it("counts each queue of the chosen hub for the search text", async () => {
    const { hubId } = await seedHubParcels();
    const { authHeader } = await createReader();

    const counts = await getAs(authHeader, COUNTS_PATH, { hubId, q: "rai" });
    const narrowed = await getAs(authHeader, COUNTS_PATH, { hubId, q: "bikash" });

    expect(counts.body.data).toEqual({
      TO_BOOK: 1,
      TO_HAND_OVER: 0,
      WITH_PARTNER: 1,
      FINISHED: 0,
    });
    expect(narrowed.body.data).toMatchObject({ TO_BOOK: 0, WITH_PARTNER: 1 });
  });

  it("refuses counts to staff without logistics access", async () => {
    const { hubId } = await seedHubParcels();
    const { authHeader } = await createRoleLimitedStaffSession(UNRELATED_PLATFORM_PERMISSION_KEY);

    const response = await getAs(authHeader, COUNTS_PATH, { hubId });

    expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
  });
});
