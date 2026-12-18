import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "#db/prisma.js";
import {
  BrandActivityAction,
  FulfilmentMode,
  FulfilmentStatus,
  PaymentStatus,
  PickupStatus,
  TrackingEventCode,
} from "#generated/prisma/enums.js";
import { brandActivityRepository } from "#modules/brand-activity/brand-activity.repository.js";
import { orderCancellationService } from "#modules/orders/cancellation/cancellation.service.js";
import { redis } from "#redis/redis.client.js";
import { createPickupForBrand } from "#test/integration/logistics-fixtures.js";
import { createBrandOwnerSession } from "#test/integration/product-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const ONE_EVENT = 1;

const readyPath = (fulfilmentGroupId: string) =>
  `/api/logistics/brand/pickups/${fulfilmentGroupId}/ready`;

const brandDetailPath = (fulfilmentGroupId: string) =>
  `/api/orders/brand/fulfilment-groups/${fulfilmentGroupId}`;

beforeEach(async () => {
  await redis.flushdb();
});

describe("brand marks a hub pickup ready", () => {
  it("moves the pickup to ready, records the event and rolls the order up", async () => {
    const { authHeader, brandId } = await createBrandOwnerSession();
    const { group, order } = await createPickupForBrand(brandId);

    const response = await request(testApp)
      .post(readyPath(group.id))
      .set("Authorization", authHeader);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      fulfilmentGroupId: group.id,
      pickupStatus: PickupStatus.READY_FOR_PICKUP,
      pickupCode: group.pickupCode,
    });
    expect(
      await prisma.trackingEvent.count({
        where: { fulfilmentGroupId: group.id, code: TrackingEventCode.READY_FOR_PICKUP },
      }),
    ).toBe(ONE_EVENT);
    const rolledUpOrder = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(rolledUpOrder.fulfilmentStatus).toBe(FulfilmentStatus.PACKED);
  });

  it("refuses an order that has not been paid for yet", async () => {
    const { authHeader, brandId } = await createBrandOwnerSession();
    const { group, order } = await createPickupForBrand(brandId);
    await prisma.order.update({
      where: { id: order.id },
      data: { paymentStatus: PaymentStatus.INITIATED },
    });

    const response = await request(testApp)
      .post(readyPath(group.id))
      .set("Authorization", authHeader);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("ORDER_NOT_PAID_YET");
  });

  it("refuses an order that was cancelled", async () => {
    const { authHeader, brandId } = await createBrandOwnerSession();
    const { group } = await createPickupForBrand(brandId);
    await prisma.orderFulfilmentGroup.update({
      where: { id: group.id },
      data: { status: FulfilmentStatus.CANCELLED },
    });

    const response = await request(testApp)
      .post(readyPath(group.id))
      .set("Authorization", authHeader);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("PICKUP_CANCELLED");
  });

  it("takes a ready pickup off the board when its order is cancelled", async () => {
    const { brandId } = await createBrandOwnerSession();
    const { buyer, group, order } = await createPickupForBrand(brandId);
    await prisma.order.update({
      where: { id: order.id },
      data: { paymentStatus: PaymentStatus.FAILED },
    });
    await prisma.orderFulfilmentGroup.update({
      where: { id: group.id },
      data: { pickupStatus: PickupStatus.READY_FOR_PICKUP },
    });

    await orderCancellationService.cancel(
      order.id,
      { type: "BUYER", userId: buyer.id },
      "Changed my mind",
    );

    const cancelledGroup = await prisma.orderFulfilmentGroup.findUniqueOrThrow({
      where: { id: group.id },
    });
    expect(cancelledGroup.pickupStatus).toBe(PickupStatus.CANCELLED);
  });

  it("answers a repeated press without recording it twice", async () => {
    const { authHeader, brandId } = await createBrandOwnerSession();
    const { group } = await createPickupForBrand(brandId);

    await request(testApp).post(readyPath(group.id)).set("Authorization", authHeader);
    const repeated = await request(testApp)
      .post(readyPath(group.id))
      .set("Authorization", authHeader);

    expect(repeated.status).toBe(200);
    expect(await prisma.trackingEvent.count({ where: { fulfilmentGroupId: group.id } })).toBe(
      ONE_EVENT,
    );
  });

  it("refuses once the rider has collected the items", async () => {
    const { authHeader, brandId } = await createBrandOwnerSession();
    const { group } = await createPickupForBrand(brandId);
    await prisma.orderFulfilmentGroup.update({
      where: { id: group.id },
      data: { pickupStatus: PickupStatus.PICKED_UP },
    });

    const response = await request(testApp)
      .post(readyPath(group.id))
      .set("Authorization", authHeader);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("PICKUP_ALREADY_MOVED_ON");
  });

  it("hides a group the brand ships itself", async () => {
    const { authHeader, brandId } = await createBrandOwnerSession();
    const { group } = await createPickupForBrand(brandId, FulfilmentMode.BRAND_SHIPS);

    const response = await request(testApp)
      .post(readyPath(group.id))
      .set("Authorization", authHeader);

    expect(response.status).toBe(404);
  });

  it("hides another brand's pickup", async () => {
    const owner = await createBrandOwnerSession();
    const otherOwner = await createBrandOwnerSession();
    const { group } = await createPickupForBrand(owner.brandId);

    const response = await request(testApp)
      .post(readyPath(group.id))
      .set("Authorization", otherOwner.authHeader);

    expect(response.status).toBe(404);
  });
});

describe("brand order views for hub-delivered orders", () => {
  it("shows the pickup code but not the customer's contact details", async () => {
    const { authHeader, brandId } = await createBrandOwnerSession();
    const { group } = await createPickupForBrand(brandId);

    const response = await request(testApp)
      .get(brandDetailPath(group.id))
      .set("Authorization", authHeader);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      fulfilmentMode: FulfilmentMode.OUTFIQE_LOGISTICS,
      pickupStatus: PickupStatus.AWAITING_BRAND,
      pickupCode: group.pickupCode,
      shipTo: null,
    });
  });

  it("still shows the customer's contact details when the brand ships itself", async () => {
    const { authHeader, brandId } = await createBrandOwnerSession();
    const { group } = await createPickupForBrand(brandId, FulfilmentMode.BRAND_SHIPS);

    const response = await request(testApp)
      .get(brandDetailPath(group.id))
      .set("Authorization", authHeader);

    expect(response.body.data.shipTo).toMatchObject({ fullName: "Test Buyer" });
  });

  it("refuses a brand's own status change on a hub-delivered order", async () => {
    const { authHeader, brandId } = await createBrandOwnerSession();
    const { group } = await createPickupForBrand(brandId);

    const response = await request(testApp)
      .patch(brandDetailPath(group.id))
      .set("Authorization", authHeader)
      .send({ status: FulfilmentStatus.PACKED });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("DELIVERED_BY_OUTFIQE");
  });
});

describe("brand activity for hub pickups", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const findEntries = (brandId: string) =>
    prisma.brandActivityLog.findMany({
      where: { brandId, action: BrandActivityAction.ORDER_MARKED_READY_FOR_PICKUP },
    });

  it("records the group once, even when the brand taps ready twice", async () => {
    const { authHeader, brandId, userId } = await createBrandOwnerSession();
    const { group } = await createPickupForBrand(brandId);

    await request(testApp).post(readyPath(group.id)).set("Authorization", authHeader);
    await request(testApp).post(readyPath(group.id)).set("Authorization", authHeader);

    const entries = await findEntries(brandId);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      actorUserId: userId,
      targetId: group.id,
      changes: {
        pickupStatus: { from: PickupStatus.AWAITING_BRAND, to: PickupStatus.READY_FOR_PICKUP },
      },
    });
  });

  it("keeps the pickup waiting and writes no event when the entry cannot be written", async () => {
    const { authHeader, brandId } = await createBrandOwnerSession();
    const { group } = await createPickupForBrand(brandId);
    vi.spyOn(brandActivityRepository, "insert").mockRejectedValueOnce(new Error("log unavailable"));

    const response = await request(testApp)
      .post(readyPath(group.id))
      .set("Authorization", authHeader);

    expect(response.status).toBe(500);
    const stored = await prisma.orderFulfilmentGroup.findUniqueOrThrow({ where: { id: group.id } });
    expect(stored.pickupStatus).toBe(PickupStatus.AWAITING_BRAND);
    expect(await prisma.trackingEvent.count({ where: { fulfilmentGroupId: group.id } })).toBe(0);
    expect(await findEntries(brandId)).toEqual([]);
  });
});
