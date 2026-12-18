import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import { NotificationEntityType, NotificationType } from "#generated/prisma/enums.js";
import {
  createBrand,
  createBrandOwner,
  seedOrganization,
} from "#test/integration/crm-access-fixtures.js";
import { createBuyer } from "#test/integration/order-fixtures.js";

import {
  notifyBrandOwnerOfStaffChange,
  notifyBrandOwnerOfStaffPriceDrop,
} from "./brand-staff.events.js";

const PRICE_BEFORE = 5_000;
const PRICE_AFTER = 3_000;

const setUpBrandWithStaffMember = async () => {
  const brand = await createBrand(`Alert Atelier ${randomUUID().slice(0, 8)}`);
  const owner = await createBrandOwner(brand.id);
  const { organization } = await seedOrganization({ linkedBrandId: brand.id });
  const staff = await createBuyer();
  return { brand, owner, organization, staff };
};

const notificationsFor = (recipientId: string, type: NotificationType) =>
  prisma.notification.findMany({ where: { recipientId, type } });

describe("telling the brand owner about staff changes", () => {
  it("tells the owner a staff member was deactivated and by whom", async () => {
    const { owner, organization, staff } = await setUpBrandWithStaffMember();
    const manager = await createBuyer();

    await notifyBrandOwnerOfStaffChange({
      organizationId: organization.id,
      memberUserId: staff.id,
      actorUserId: manager.id,
      change: "DEACTIVATED",
      roleName: null,
      eventId: randomUUID(),
    });

    const [notification] = await notificationsFor(owner.id, NotificationType.BRAND_STAFF_CHANGED);
    expect(notification).toMatchObject({
      actorId: manager.id,
      entityType: NotificationEntityType.USER,
      entityId: staff.id,
    });
    expect(notification?.metadata).toMatchObject({
      brandStaffChange: "DEACTIVATED",
      crmMemberName: staff.name,
      actor: { id: manager.id },
    });
  });

  it("carries the new role name on a role change", async () => {
    const { owner, organization, staff } = await setUpBrandWithStaffMember();
    const manager = await createBuyer();

    await notifyBrandOwnerOfStaffChange({
      organizationId: organization.id,
      memberUserId: staff.id,
      actorUserId: manager.id,
      change: "ROLE_CHANGED",
      roleName: "Pricing",
      eventId: randomUUID(),
    });

    const [notification] = await notificationsFor(owner.id, NotificationType.BRAND_STAFF_CHANGED);
    expect(notification?.metadata).toMatchObject({
      brandStaffChange: "ROLE_CHANGED",
      brandStaffRoleName: "Pricing",
    });
  });

  it("tells the owner when someone joins, naming the person who joined", async () => {
    const { owner, organization, staff } = await setUpBrandWithStaffMember();

    await notifyBrandOwnerOfStaffChange({
      organizationId: organization.id,
      memberUserId: staff.id,
      actorUserId: staff.id,
      change: "JOINED",
      roleName: null,
      eventId: randomUUID(),
    });

    const [notification] = await notificationsFor(owner.id, NotificationType.BRAND_STAFF_CHANGED);
    expect(notification?.metadata).toMatchObject({
      brandStaffChange: "JOINED",
      crmMemberName: staff.name,
    });
  });

  it("writes one notification when the same event is delivered twice", async () => {
    const { owner, organization, staff } = await setUpBrandWithStaffMember();
    const notice = {
      organizationId: organization.id,
      memberUserId: staff.id,
      actorUserId: staff.id,
      change: "JOINED" as const,
      roleName: null,
      eventId: randomUUID(),
    };

    await notifyBrandOwnerOfStaffChange(notice);
    await notifyBrandOwnerOfStaffChange(notice);

    expect(await notificationsFor(owner.id, NotificationType.BRAND_STAFF_CHANGED)).toHaveLength(1);
  });

  it("stays quiet when the owner made the change themselves", async () => {
    const { owner, organization, staff } = await setUpBrandWithStaffMember();

    await notifyBrandOwnerOfStaffChange({
      organizationId: organization.id,
      memberUserId: staff.id,
      actorUserId: owner.id,
      change: "REACTIVATED",
      roleName: null,
      eventId: randomUUID(),
    });

    expect(await notificationsFor(owner.id, NotificationType.BRAND_STAFF_CHANGED)).toHaveLength(0);
  });

  it("does nothing for a workspace that isn't a brand's", async () => {
    const { organization } = await seedOrganization();
    const staff = await createBuyer();

    await notifyBrandOwnerOfStaffChange({
      organizationId: organization.id,
      memberUserId: staff.id,
      actorUserId: staff.id,
      change: "JOINED",
      roleName: null,
      eventId: randomUUID(),
    });

    expect(await prisma.notification.count({ where: { entityId: staff.id } })).toBe(0);
  });
});

describe("telling the brand owner about a big staff price drop", () => {
  it("names the product, both prices and the staff member", async () => {
    const { brand, owner, staff } = await setUpBrandWithStaffMember();
    const productId = randomUUID();

    await notifyBrandOwnerOfStaffPriceDrop({
      brandId: brand.id,
      productId,
      productName: "Linen Shirt",
      actorUserId: staff.id,
      priceBefore: PRICE_BEFORE,
      priceAfter: PRICE_AFTER,
      eventId: randomUUID(),
    });

    const [notification] = await notificationsFor(
      owner.id,
      NotificationType.BRAND_STAFF_PRICE_DROP,
    );
    expect(notification).toMatchObject({
      actorId: staff.id,
      entityType: NotificationEntityType.PRODUCT,
      entityId: productId,
    });
    expect(notification?.metadata).toMatchObject({
      productName: "Linen Shirt",
      priceDropFrom: PRICE_BEFORE,
      priceDropTo: PRICE_AFTER,
      actor: { id: staff.id },
    });
  });

  it("writes one notification when the same event is delivered twice", async () => {
    const { brand, owner, staff } = await setUpBrandWithStaffMember();
    const drop = {
      brandId: brand.id,
      productId: randomUUID(),
      productName: "Linen Shirt",
      actorUserId: staff.id,
      priceBefore: PRICE_BEFORE,
      priceAfter: PRICE_AFTER,
      eventId: randomUUID(),
    };

    await notifyBrandOwnerOfStaffPriceDrop(drop);
    await notifyBrandOwnerOfStaffPriceDrop(drop);

    expect(await notificationsFor(owner.id, NotificationType.BRAND_STAFF_PRICE_DROP)).toHaveLength(
      1,
    );
  });

  it("stays quiet when the owner cut the price themselves", async () => {
    const { brand, owner } = await setUpBrandWithStaffMember();

    await notifyBrandOwnerOfStaffPriceDrop({
      brandId: brand.id,
      productId: randomUUID(),
      productName: "Linen Shirt",
      actorUserId: owner.id,
      priceBefore: PRICE_BEFORE,
      priceAfter: PRICE_AFTER,
      eventId: randomUUID(),
    });

    expect(await notificationsFor(owner.id, NotificationType.BRAND_STAFF_PRICE_DROP)).toHaveLength(
      0,
    );
  });
});
