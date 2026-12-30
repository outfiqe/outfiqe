import { randomUUID } from "node:crypto";

import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DEACTIVATED_PERSON_NAME } from "#constants/person-visibility.constants.js";
import { prisma } from "#db/prisma.js";
import {
  BrandActivityAction,
  BrandActivityOutcome,
  BrandRole,
  UserRole,
} from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import { giveBrandBusinessDetails } from "#test/integration/brand-compliance-fixtures.js";
import { makeBrandPickupReady } from "#test/integration/hub-fixtures.js";
import {
  type BrandOwnerSession,
  createBrandOwnerSession,
  ensureProductType,
} from "#test/integration/product-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import { uniquePhone } from "#test/integration/unique-values.js";

import {
  BRAND_ACTIVITY_RETENTION_DAYS,
  MAX_BRAND_ACTIVITY_PAGE_SIZE,
} from "./brand-activity.constants.js";
import { brandActivityRepository } from "./brand-activity.repository.js";
import { runBrandActivityRetentionSweep } from "./brand-activity.retention.js";

const ACTIVITY_PATH = "/api/brands/me/activity";
const PRODUCTS_PATH = "/api/products";
const SIZE_STANDARDS_PATH = "/api/size-standards";
const OK_STATUS = 200;
const CREATED_STATUS = 201;
const BAD_REQUEST_STATUS = 400;
const FORBIDDEN_STATUS = 403;
const UNPROCESSABLE_STATUS = 422;
const INTERNAL_ERROR_STATUS = 500;
const INITIAL_PRICE = 2_500;
const INITIAL_STOCK = 5;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

type ActivityEntry = {
  id: string;
  action: BrandActivityAction;
  outcome: BrandActivityOutcome;
  attemptedPermission: string | null;
  actorUserId: string | null;
  actorName: string;
  actorBrandRole: BrandRole;
  targetId: string | null;
  changes: Record<string, { from: unknown; to: unknown }>;
};

type ActivityPage = { entries: ActivityEntry[]; nextCursor: string | null };

type ProductResponse = { id: string; sizes: { id: string; label: string; stock: number }[] };

const createUploadingBrandOwnerSession = async (): Promise<BrandOwnerSession> => {
  const session = await createBrandOwnerSession();
  await makeBrandPickupReady(session.brandId);
  await giveBrandBusinessDetails(session.brandId);
  return session;
};

const createStaffSession = async ({ brandId }: BrandOwnerSession): Promise<BrandOwnerSession> => {
  const suffix = randomUUID().slice(0, 8);
  const staffUser = await prisma.user.create({
    data: {
      email: `brand-staff-${suffix}@outfiqe.test`,
      name: "Brand Staff",
      handle: `brand-staff-${suffix}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      role: UserRole.BRAND_OWNER,
    },
  });
  await prisma.brandMembership.create({
    data: { userId: staffUser.id, brandId, role: BrandRole.STAFF },
  });
  const { accessToken } = generateTokenpair({ sub: staffUser.id, role: UserRole.BRAND_OWNER });
  return { userId: staffUser.id, brandId, authHeader: `Bearer ${accessToken}` };
};

const createCategorySlug = async (): Promise<string> => {
  const slug = `activity-cat-${randomUUID().slice(0, 8)}`;
  await prisma.category.create({ data: { slug, name: "Activity Category" } });
  return slug;
};

const createSizeStandardViaApi = async (session: BrandOwnerSession, labels: string[]) => {
  const response = await request(testApp)
    .post(SIZE_STANDARDS_PATH)
    .set("Authorization", session.authHeader)
    .send({ name: `Letter ${randomUUID().slice(0, 4)}`, labels });
  expect(response.status).toBe(CREATED_STATUS);
  const { id, labels: createdLabels } = response.body.data as {
    id: string;
    labels: { id: string; label: string }[];
  };
  return { id, labels: createdLabels };
};

const createProductViaApi = async (session: BrandOwnerSession): Promise<ProductResponse> => {
  await ensureProductType();
  const standard = await createSizeStandardViaApi(session, ["M", "L"]);
  const response = await request(testApp)
    .post(PRODUCTS_PATH)
    .set("Authorization", session.authHeader)
    .send({
      name: "Activity Kurta",
      audience: "UNISEX",
      price: INITIAL_PRICE,
      type: "tops",
      categories: [await createCategorySlug()],
      sizeStandardId: standard.id,
      sizes: standard.labels.map(({ id }) => ({ standardLabelId: id, stock: INITIAL_STOCK })),
    });
  expect(response.status).toBe(CREATED_STATUS);
  return response.body.data as ProductResponse;
};

const patchProduct = (session: BrandOwnerSession, productId: string, body: object) =>
  request(testApp)
    .patch(`${PRODUCTS_PATH}/${productId}`)
    .set("Authorization", session.authHeader)
    .send(body);

const fetchActivity = async (
  session: BrandOwnerSession,
  query: Record<string, string | number> = {},
): Promise<ActivityPage> => {
  const response = await request(testApp)
    .get(ACTIVITY_PATH)
    .set("Authorization", session.authHeader)
    .query(query);
  expect(response.status).toBe(OK_STATUS);
  return response.body.data as ActivityPage;
};

const findEntries = async (session: BrandOwnerSession, action: BrandActivityAction) => {
  const { entries } = await fetchActivity(session, { limit: MAX_BRAND_ACTIVITY_PAGE_SIZE });
  return entries.filter((entry) => entry.action === action);
};

const insertEntryCreatedDaysAgo = (brandId: string, actorUserId: string, daysAgo: number) =>
  prisma.brandActivityLog.create({
    data: {
      brandId,
      actorUserId,
      actorBrandRole: BrandRole.OWNER,
      action: BrandActivityAction.PRODUCT_UPDATED,
      targetType: "product",
      createdAt: new Date(Date.now() - daysAgo * MILLISECONDS_PER_DAY),
    },
  });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GET /api/brands/me/activity", () => {
  it("shows only the signed-in brand's entries", async () => {
    const ownBrand = await createUploadingBrandOwnerSession();
    const otherBrand = await createUploadingBrandOwnerSession();
    const ownProduct = await createProductViaApi(ownBrand);
    const otherProduct = await createProductViaApi(otherBrand);

    const { entries } = await fetchActivity(ownBrand, { limit: MAX_BRAND_ACTIVITY_PAGE_SIZE });

    const targetIds = entries.map(({ targetId }) => targetId);
    expect(targetIds).toContain(ownProduct.id);
    expect(targetIds).not.toContain(otherProduct.id);
    const rowsForOtherBrand = await prisma.brandActivityLog.count({
      where: { brandId: otherBrand.brandId },
    });
    expect(rowsForOtherBrand).toBeGreaterThan(0);
  });

  it("records who did it, in what role, from where", async () => {
    const owner = await createUploadingBrandOwnerSession();
    const product = await createProductViaApi(owner);

    const [created] = await findEntries(owner, BrandActivityAction.PRODUCT_CREATED);

    expect(created).toMatchObject({
      actorUserId: owner.userId,
      actorName: "Brand Owner",
      actorBrandRole: BrandRole.OWNER,
      outcome: BrandActivityOutcome.SUCCESS,
      targetId: product.id,
      changes: {
        name: { from: null, to: "Activity Kurta" },
        price: { from: null, to: INITIAL_PRICE },
      },
    });
    const stored = await prisma.brandActivityLog.findUniqueOrThrow({ where: { id: created?.id } });
    expect(stored.ipAddress).not.toBeNull();
  });

  it("names a deleted account neutrally and keeps its entries", async () => {
    const owner = await createUploadingBrandOwnerSession();
    const staff = await createStaffSession(owner);
    await prisma.brandActivityLog.create({
      data: {
        brandId: owner.brandId,
        actorUserId: staff.userId,
        actorBrandRole: BrandRole.STAFF,
        action: BrandActivityAction.PRODUCT_UPDATED,
        targetType: "product",
      },
    });

    await prisma.user.delete({ where: { id: staff.userId } });

    const { entries } = await fetchActivity(owner);
    expect(entries).toMatchObject([
      { actorUserId: null, actorName: DEACTIVATED_PERSON_NAME, actorBrandRole: BrandRole.STAFF },
    ]);
  });

  describe("filters and pages", () => {
    it("filters by actor, by area and by date range", async () => {
      const owner = await createUploadingBrandOwnerSession();
      const staff = await createStaffSession(owner);
      const product = await createProductViaApi(owner);
      await patchProduct(owner, product.id, { price: INITIAL_PRICE + 500 });
      await prisma.brandActivityLog.create({
        data: {
          brandId: owner.brandId,
          actorUserId: staff.userId,
          actorBrandRole: BrandRole.STAFF,
          action: BrandActivityAction.STOCK_ADJUSTED,
          targetType: "product",
        },
      });

      const byStaff = await fetchActivity(owner, { actorUserId: staff.userId });
      const byPricesArea = await fetchActivity(owner, { area: "prices" });
      const inTheFuture = await fetchActivity(owner, {
        from: new Date(Date.now() + MILLISECONDS_PER_DAY).toISOString(),
      });

      expect(byStaff.entries.map(({ action }) => action)).toEqual([
        BrandActivityAction.STOCK_ADJUSTED,
      ]);
      expect(byPricesArea.entries.map(({ action }) => action)).toEqual([
        BrandActivityAction.PRODUCT_PRICE_CHANGED,
      ]);
      expect(inTheFuture.entries).toEqual([]);
    });

    it("pages newest first and ends with a null cursor", async () => {
      const owner = await createUploadingBrandOwnerSession();
      const product = await createProductViaApi(owner);
      await patchProduct(owner, product.id, { name: "Second name" });
      await patchProduct(owner, product.id, { name: "Third name" });

      const firstPage = await fetchActivity(owner, { limit: 2 });
      const secondPage = await fetchActivity(owner, {
        limit: 2,
        cursor: firstPage.nextCursor ?? "",
      });

      expect(firstPage.entries).toHaveLength(2);
      expect(firstPage.entries[0]?.changes).toEqual({
        name: { from: "Second name", to: "Third name" },
      });
      expect(firstPage.nextCursor).not.toBeNull();
      expect(secondPage.entries.map(({ action }) => action)).toEqual([
        BrandActivityAction.PRODUCT_CREATED,
        BrandActivityAction.SIZE_STANDARD_CREATED,
      ]);
      expect(secondPage.nextCursor).toBeNull();
    });

    it("returns an empty first page for a brand with no activity", async () => {
      const owner = await createUploadingBrandOwnerSession();

      await expect(fetchActivity(owner)).resolves.toEqual({ entries: [], nextCursor: null });
    });

    it("accepts the largest page size", async () => {
      const owner = await createUploadingBrandOwnerSession();

      await expect(
        fetchActivity(owner, { limit: MAX_BRAND_ACTIVITY_PAGE_SIZE }),
      ).resolves.toBeDefined();
    });

    it.each([0, -1, MAX_BRAND_ACTIVITY_PAGE_SIZE + 1])("refuses a limit of %i", async (limit) => {
      const owner = await createUploadingBrandOwnerSession();

      const response = await request(testApp)
        .get(ACTIVITY_PATH)
        .set("Authorization", owner.authHeader)
        .query({ limit });

      expect(response.status).toBe(UNPROCESSABLE_STATUS);
    });

    it("lists the brand's actors and areas as filter choices", async () => {
      const owner = await createUploadingBrandOwnerSession();
      await createProductViaApi(owner);

      const response = await request(testApp)
        .get(`${ACTIVITY_PATH}/filters`)
        .set("Authorization", owner.authHeader);

      expect(response.status).toBe(OK_STATUS);
      expect(response.body.data.actors).toEqual([{ id: owner.userId, name: "Brand Owner" }]);
      expect(response.body.data.areas).toContain("prices");
    });
  });
});

describe("recording catalogue changes", () => {
  it("writes exactly the changed fields of a product update", async () => {
    const owner = await createUploadingBrandOwnerSession();
    const product = await createProductViaApi(owner);

    const response = await patchProduct(owner, product.id, {
      name: "Renamed Kurta",
      price: INITIAL_PRICE,
      material: "Cotton",
    });

    expect(response.status).toBe(OK_STATUS);
    const [updated] = await findEntries(owner, BrandActivityAction.PRODUCT_UPDATED);
    expect(updated?.changes).toEqual({
      name: { from: "Activity Kurta", to: "Renamed Kurta" },
      material: { from: null, to: "Cotton" },
    });
    expect(await findEntries(owner, BrandActivityAction.PRODUCT_PRICE_CHANGED)).toEqual([]);
  });

  it("records a price change as its own entry with the old and new price", async () => {
    const owner = await createUploadingBrandOwnerSession();
    const product = await createProductViaApi(owner);

    await patchProduct(owner, product.id, { price: 3_000, name: "Pricier Kurta" });

    const [priceChange] = await findEntries(owner, BrandActivityAction.PRODUCT_PRICE_CHANGED);
    const [update] = await findEntries(owner, BrandActivityAction.PRODUCT_UPDATED);
    expect(priceChange?.changes).toEqual({ price: { from: INITIAL_PRICE, to: 3_000 } });
    expect(update?.changes).toEqual({ name: { from: "Activity Kurta", to: "Pricier Kurta" } });
  });

  it("records nothing when an update changes nothing", async () => {
    const owner = await createUploadingBrandOwnerSession();
    const product = await createProductViaApi(owner);

    await patchProduct(owner, product.id, { name: "Activity Kurta" });

    expect(await findEntries(owner, BrandActivityAction.PRODUCT_UPDATED)).toEqual([]);
  });

  it("records a product deletion with its name", async () => {
    const owner = await createUploadingBrandOwnerSession();
    const product = await createProductViaApi(owner);

    const response = await request(testApp)
      .delete(`${PRODUCTS_PATH}/${product.id}`)
      .set("Authorization", owner.authHeader);

    expect(response.status).toBe(OK_STATUS);
    const [deleted] = await findEntries(owner, BrandActivityAction.PRODUCT_DELETED);
    expect(deleted?.changes).toEqual({ name: { from: "Activity Kurta", to: null } });
  });

  it("records the old and new quantity of each adjusted size", async () => {
    const owner = await createUploadingBrandOwnerSession();
    const product = await createProductViaApi(owner);
    const [firstSize, secondSize] = product.sizes;

    const response = await request(testApp)
      .patch(`${PRODUCTS_PATH}/${product.id}/stock`)
      .set("Authorization", owner.authHeader)
      .send({
        adjustments: [
          { sizeId: firstSize?.id, delta: 3 },
          { sizeId: secondSize?.id, delta: -2 },
        ],
      });

    expect(response.status).toBe(OK_STATUS);
    const [adjusted] = await findEntries(owner, BrandActivityAction.STOCK_ADJUSTED);
    expect(adjusted?.changes).toEqual({
      [firstSize?.label ?? ""]: { from: INITIAL_STOCK, to: INITIAL_STOCK + 3 },
      [secondSize?.label ?? ""]: { from: INITIAL_STOCK, to: INITIAL_STOCK - 2 },
    });
  });

  it("leaves no entry and no stock change when a stock adjustment fails", async () => {
    const owner = await createUploadingBrandOwnerSession();
    const product = await createProductViaApi(owner);
    const [firstSize, secondSize] = product.sizes;

    const response = await request(testApp)
      .patch(`${PRODUCTS_PATH}/${product.id}/stock`)
      .set("Authorization", owner.authHeader)
      .send({
        adjustments: [
          { sizeId: firstSize?.id, delta: 3 },
          { sizeId: secondSize?.id, delta: -(INITIAL_STOCK + 1) },
        ],
      });

    expect(response.status).toBe(BAD_REQUEST_STATUS);
    expect(await findEntries(owner, BrandActivityAction.STOCK_ADJUSTED)).toEqual([]);
    const sizes = await prisma.productSize.findMany({ where: { productId: product.id } });
    expect(sizes.map(({ stock }) => stock)).toEqual([INITIAL_STOCK, INITIAL_STOCK]);
  });

  it("rolls the change back when its entry cannot be written", async () => {
    const owner = await createUploadingBrandOwnerSession();
    const product = await createProductViaApi(owner);
    vi.spyOn(brandActivityRepository, "insert").mockRejectedValueOnce(new Error("log unavailable"));

    const response = await patchProduct(owner, product.id, { price: 9_999 });

    expect(response.status).toBe(INTERNAL_ERROR_STATUS);
    const stored = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(stored.price).toBe(INITIAL_PRICE);
  });

  it("records setting, changing and removing a discount with old and new values", async () => {
    const owner = await createUploadingBrandOwnerSession();
    const product = await createProductViaApi(owner);
    const discountPath = `${PRODUCTS_PATH}/${product.id}/discount`;
    const startsAt = new Date(Date.now() - MILLISECONDS_PER_DAY).toISOString();

    await request(testApp)
      .post(discountPath)
      .set("Authorization", owner.authHeader)
      .send({ discountType: "PERCENT", percentBasisPoints: 1_000, startsAt });
    await request(testApp)
      .patch(discountPath)
      .set("Authorization", owner.authHeader)
      .send({ percentBasisPoints: 1_500 });
    await request(testApp).delete(discountPath).set("Authorization", owner.authHeader);

    const [set] = await findEntries(owner, BrandActivityAction.DISCOUNT_SET);
    const [updated] = await findEntries(owner, BrandActivityAction.DISCOUNT_UPDATED);
    const [removed] = await findEntries(owner, BrandActivityAction.DISCOUNT_REMOVED);
    expect(set?.changes).toMatchObject({
      discountType: { from: null, to: "PERCENT" },
      percentBasisPoints: { from: null, to: 1_000 },
    });
    expect(updated?.changes).toEqual({ percentBasisPoints: { from: 1_000, to: 1_500 } });
    expect(removed?.changes).toMatchObject({
      discountType: { from: "PERCENT", to: null },
      percentBasisPoints: { from: 1_500, to: null },
    });
  });

  it("records creating, renaming and archiving a size standard", async () => {
    const owner = await createUploadingBrandOwnerSession();
    const standard = await createSizeStandardViaApi(owner, ["S", "M"]);

    await request(testApp)
      .patch(`${SIZE_STANDARDS_PATH}/${standard.id}`)
      .set("Authorization", owner.authHeader)
      .send({ labels: ["S", "M", "L"] });
    await request(testApp)
      .delete(`${SIZE_STANDARDS_PATH}/${standard.id}`)
      .set("Authorization", owner.authHeader);

    const [created] = await findEntries(owner, BrandActivityAction.SIZE_STANDARD_CREATED);
    const [updated] = await findEntries(owner, BrandActivityAction.SIZE_STANDARD_UPDATED);
    const [archived] = await findEntries(owner, BrandActivityAction.SIZE_STANDARD_ARCHIVED);
    expect(created?.changes).toMatchObject({ labels: { from: null, to: ["S", "M"] } });
    expect(updated?.changes).toEqual({
      labels: { from: ["S", "M"], to: ["S", "M", "L"] },
    });
    expect(archived?.changes).toMatchObject({ name: { to: null } });
  });
});

describe("refused attempts", () => {
  it("records a denied entry when a staff member lacks the permission", async () => {
    const owner = await createUploadingBrandOwnerSession();
    const staff = await createStaffSession(owner);
    const product = await createProductViaApi(owner);

    const response = await patchProduct(staff, product.id, { price: 1 });

    expect(response.status).toBe(FORBIDDEN_STATUS);
    expect(response.body.code).toBe("BRAND_PERMISSION_DENIED");
    const [denied] = await findEntries(owner, BrandActivityAction.PERMISSION_DENIED);
    expect(denied).toMatchObject({
      actorUserId: staff.userId,
      actorBrandRole: BrandRole.STAFF,
      outcome: BrandActivityOutcome.DENIED,
      attemptedPermission: "products:edit",
    });
    const unchanged = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(unchanged.price).toBe(INITIAL_PRICE);
  });

  it("keeps the activity log itself away from staff and records the attempt", async () => {
    const owner = await createUploadingBrandOwnerSession();
    const staff = await createStaffSession(owner);

    const response = await request(testApp)
      .get(ACTIVITY_PATH)
      .set("Authorization", staff.authHeader);

    expect(response.status).toBe(FORBIDDEN_STATUS);
    const [denied] = await findEntries(owner, BrandActivityAction.PERMISSION_DENIED);
    expect(denied?.attemptedPermission).toBe("activity_log:view");
  });

  it("still refuses with 403 when the denied entry cannot be written", async () => {
    const owner = await createUploadingBrandOwnerSession();
    const staff = await createStaffSession(owner);
    vi.spyOn(brandActivityRepository, "insert").mockRejectedValue(new Error("log unavailable"));

    const response = await request(testApp)
      .get(ACTIVITY_PATH)
      .set("Authorization", staff.authHeader);

    expect(response.status).toBe(FORBIDDEN_STATUS);
  });
});

describe("the append-only log", () => {
  it("refuses to change a row", async () => {
    const owner = await createUploadingBrandOwnerSession();
    const entry = await insertEntryCreatedDaysAgo(owner.brandId, owner.userId, 0);

    await expect(
      prisma.brandActivityLog.update({ where: { id: entry.id }, data: { ipAddress: "10.0.0.1" } }),
    ).rejects.toThrow(/append-only/);
  });

  it("refuses to delete a row inside the retention period", async () => {
    const owner = await createUploadingBrandOwnerSession();
    const entry = await insertEntryCreatedDaysAgo(
      owner.brandId,
      owner.userId,
      BRAND_ACTIVITY_RETENTION_DAYS - 1,
    );

    await expect(prisma.brandActivityLog.delete({ where: { id: entry.id } })).rejects.toThrow(
      /retention period/,
    );
  });

  it("allows deleting a row past the retention period", async () => {
    const owner = await createUploadingBrandOwnerSession();
    const entry = await insertEntryCreatedDaysAgo(
      owner.brandId,
      owner.userId,
      BRAND_ACTIVITY_RETENTION_DAYS + 1,
    );

    await prisma.brandActivityLog.delete({ where: { id: entry.id } });

    expect(await prisma.brandActivityLog.count({ where: { id: entry.id } })).toBe(0);
  });

  it("refuses to delete the brand an entry belongs to", async () => {
    const owner = await createUploadingBrandOwnerSession();
    await insertEntryCreatedDaysAgo(owner.brandId, owner.userId, 0);

    await expect(prisma.brand.delete({ where: { id: owner.brandId } })).rejects.toThrow();
  });
});

describe("runBrandActivityRetentionSweep", () => {
  it("deletes only the rows past the retention period", async () => {
    const owner = await createUploadingBrandOwnerSession();
    const expired = await insertEntryCreatedDaysAgo(
      owner.brandId,
      owner.userId,
      BRAND_ACTIVITY_RETENTION_DAYS + 30,
    );
    const justInside = await insertEntryCreatedDaysAgo(
      owner.brandId,
      owner.userId,
      BRAND_ACTIVITY_RETENTION_DAYS - 1,
    );
    const fresh = await insertEntryCreatedDaysAgo(owner.brandId, owner.userId, 0);

    const { deleted } = await runBrandActivityRetentionSweep();

    expect(deleted).toBe(1);
    const survivors = await prisma.brandActivityLog.findMany({ select: { id: true } });
    expect(survivors.map(({ id }) => id).sort()).toEqual([justInside.id, fresh.id].sort());
    expect(survivors.map(({ id }) => id)).not.toContain(expired.id);
  });
});
