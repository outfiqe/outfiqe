import { randomUUID } from "node:crypto";

import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { HTTP_STATUS, IDEMPOTENCY_HEADER } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { PaymentMethod, PaymentStatus } from "#generated/prisma/enums.js";
import { redis } from "#redis/redis.client.js";
import {
  checkInAndPassEveryBag,
  createOrderOnItsWayToHub,
} from "#test/integration/hub-operation-fixtures.js";
import { createBagTag } from "#test/integration/logistics-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const HUB_PATH = "/api/logistics/hub";
const NO_SPOTS = 0;
const ONE_SPOT = 1;
const TWO_SPOTS = 2;
const AMPLE_SPOTS = 10;
const ONE_BAG_LINE = [{ unitPrice: 500, qty: 1 }];
const TWO_BAG_LINES = [
  { unitPrice: 500, qty: 1 },
  { unitPrice: 600, qty: 1 },
];

const createOrder = (lines: { unitPrice: number; qty: number }[] = ONE_BAG_LINE) =>
  createOrderOnItsWayToHub({
    paymentMethod: PaymentMethod.COD,
    paymentStatus: PaymentStatus.DUE,
    lines,
  });

type OrderFixture = Awaited<ReturnType<typeof createOrder>>;
type Pickup = OrderFixture["pickups"][number];

const setShelfSpotCount = (hubId: string, shelfSpotCount: number) =>
  prisma.hub.update({ where: { id: hubId }, data: { shelfSpotCount } });

const createOrderAtHub = async (
  { hub, staff }: OrderFixture,
  lines: { unitPrice: number; qty: number }[] = ONE_BAG_LINE,
): Promise<OrderFixture> => {
  const order = await createOrder(lines);
  await prisma.orderFulfilmentGroup.updateMany({
    where: { orderId: order.order.id },
    data: { hubId: hub.id },
  });
  const pickups: Pickup[] = [];
  for (const pickup of order.pickups) {
    const bagTag = await createBagTag(hub.id, staff.userId);
    pickups.push({ ...pickup, bagTagCode: bagTag.code });
  }
  return { ...order, hub, staff, pickups };
};

const requirePickup = ({ pickups }: OrderFixture, pickupIndex = 0): Pickup => {
  const pickup = pickups[pickupIndex];
  if (!pickup) throw new Error("Expected a pickup.");
  return pickup;
};

const checkIn = async (order: OrderFixture, pickupIndex = 0) => {
  const { pickupCode, bagTagCode, qty } = requirePickup(order, pickupIndex);
  const response = await request(testApp)
    .post(`${HUB_PATH}/check-ins`)
    .set("Authorization", order.staff.authHeader)
    .set(IDEMPOTENCY_HEADER, `shelf-${randomUUID()}`)
    .send({ hubId: order.hub.id, code: pickupCode, countedUnits: qty, bagTagCode });
  expect(response.status).toBe(HTTP_STATUS.OK);
  return response.body.data.shelf;
};

const listSpots = (hubId: string) =>
  prisma.hubShelfSpot.findMany({
    where: { hubId },
    orderBy: { spotNumber: "asc" },
    select: { orderId: true, spotNumber: true },
  });

const createShelvedOrder = async (shelfSpotCount: number, lines = ONE_BAG_LINE) => {
  const order = await createOrder(lines);
  await setShelfSpotCount(order.hub.id, shelfSpotCount);
  return order;
};

beforeEach(async () => {
  await redis.flushdb();
});

describe("hub shelf spots at check-in", () => {
  it("keeps an order's bags on one spot and counts how many are in", async () => {
    const order = await createShelvedOrder(AMPLE_SPOTS, TWO_BAG_LINES);

    const firstShelf = await checkIn(order, 0);
    const secondShelf = await checkIn(order, 1);

    expect(firstShelf).toEqual({
      isInUse: true,
      isBagWaitingToPack: true,
      spotNumber: 1,
      bagsAtHub: 1,
      bagsExpected: 2,
    });
    expect(secondShelf).toEqual({
      isInUse: true,
      isBagWaitingToPack: true,
      spotNumber: 1,
      bagsAtHub: 2,
      bagsExpected: 2,
    });

    const listed = await request(testApp)
      .get(`${HUB_PATH}/orders-to-pack`)
      .query({ hubId: order.hub.id })
      .set("Authorization", order.staff.authHeader);
    expect(listed.body.data.items[0]).toMatchObject({ shelfSpotNumber: 1 });

    const lookedUp = await request(testApp)
      .get(`${HUB_PATH}/bags/lookup`)
      .query({ hubId: order.hub.id, code: requirePickup(order).bagTagCode })
      .set("Authorization", order.staff.authHeader);
    expect(lookedUp.body.data.orderToPack).toMatchObject({ shelfSpotNumber: 1 });
  });

  it("gives different orders different spots, lowest first", async () => {
    const firstOrder = await createShelvedOrder(AMPLE_SPOTS);
    const secondOrder = await createOrderAtHub(firstOrder);

    expect(await checkIn(firstOrder)).toMatchObject({ spotNumber: 1 });
    expect(await checkIn(secondOrder)).toMatchObject({ spotNumber: 2 });
  });

  it("never gives two orders checked in at once the same spot", async () => {
    const firstOrder = await createShelvedOrder(AMPLE_SPOTS);
    const secondOrder = await createOrderAtHub(firstOrder);

    const shelves = await Promise.all([checkIn(firstOrder), checkIn(secondOrder)]);

    expect(shelves.map(({ spotNumber }) => spotNumber).sort()).toEqual([1, 2]);
  });

  it("gives two bags of one order checked in at once the same spot", async () => {
    const order = await createShelvedOrder(AMPLE_SPOTS, TWO_BAG_LINES);

    const shelves = await Promise.all([checkIn(order, 0), checkIn(order, 1)]);

    expect(shelves.map(({ spotNumber }) => spotNumber)).toEqual([1, 1]);
    expect(await listSpots(order.hub.id)).toHaveLength(ONE_SPOT);
  });

  it("still checks a bag in when every spot is taken", async () => {
    const firstOrder = await createShelvedOrder(ONE_SPOT);
    const secondOrder = await createOrderAtHub(firstOrder);
    await checkIn(firstOrder);

    const shelf = await checkIn(secondOrder);

    expect(shelf).toEqual({
      isInUse: true,
      isBagWaitingToPack: true,
      spotNumber: null,
      bagsAtHub: 1,
      bagsExpected: 1,
    });
  });

  it("reuses a spot once its order has been packed", async () => {
    const firstOrder = await createShelvedOrder(ONE_SPOT);
    const secondOrder = await createOrderAtHub(firstOrder);
    await checkInAndPassEveryBag(firstOrder);
    const packed = await request(testApp)
      .post(`${HUB_PATH}/orders/${firstOrder.order.id}/parcels`)
      .set("Authorization", firstOrder.staff.authHeader)
      .send({ weightGrams: 900, parcelCount: 1 });
    expect(packed.status).toBe(HTTP_STATUS.CREATED);

    expect(await checkIn(secondOrder)).toMatchObject({ spotNumber: 1 });
    expect(await listSpots(firstOrder.hub.id)).toEqual([
      { orderId: secondOrder.order.id, spotNumber: 1 },
    ]);
  });

  it("frees the spot of an order whose bag was fully refunded", async () => {
    const firstOrder = await createShelvedOrder(ONE_SPOT);
    const secondOrder = await createOrderAtHub(firstOrder);
    await checkIn(firstOrder);
    const { itemId, qty } = requirePickup(firstOrder);
    await prisma.orderItem.update({ where: { id: itemId }, data: { refundedQty: qty } });

    expect(await checkIn(secondOrder)).toMatchObject({ spotNumber: 1 });
  });

  it("keeps a fully refunded bag off the shelf its order already holds", async () => {
    const order = await createShelvedOrder(AMPLE_SPOTS, TWO_BAG_LINES);
    await checkIn(order, 0);
    const { itemId, qty } = requirePickup(order, 1);
    await prisma.orderItem.update({ where: { id: itemId }, data: { refundedQty: qty } });

    expect(await checkIn(order, 1)).toEqual({
      isInUse: true,
      isBagWaitingToPack: false,
      spotNumber: null,
      bagsAtHub: 1,
      bagsExpected: 1,
    });
    expect(await listSpots(order.hub.id)).toEqual([{ orderId: order.order.id, spotNumber: 1 }]);
  });

  it("stays out of the way at a hub with no spots", async () => {
    const order = await createShelvedOrder(NO_SPOTS);

    const shelf = await checkIn(order);

    expect(shelf).toEqual({
      isInUse: false,
      isBagWaitingToPack: true,
      spotNumber: null,
      bagsAtHub: 1,
      bagsExpected: 1,
    });
    expect(await listSpots(order.hub.id)).toEqual([]);
  });

  it("assigns a spot when an already checked-in bag is scanned again", async () => {
    const order = await createShelvedOrder(NO_SPOTS);
    await checkIn(order);
    await setShelfSpotCount(order.hub.id, AMPLE_SPOTS);

    expect(await checkIn(order)).toMatchObject({ isInUse: true, spotNumber: 1 });
  });

  it("leaves orders where they are when the count is lowered", async () => {
    const firstOrder = await createShelvedOrder(TWO_SPOTS);
    const secondOrder = await createOrderAtHub(firstOrder);
    const thirdOrder = await createOrderAtHub(firstOrder);
    await checkIn(firstOrder);
    await checkIn(secondOrder);
    await setShelfSpotCount(firstOrder.hub.id, ONE_SPOT);

    expect(await checkIn(secondOrder)).toMatchObject({ spotNumber: 2 });
    expect(await checkIn(thirdOrder)).toMatchObject({ spotNumber: null });
  });
});
