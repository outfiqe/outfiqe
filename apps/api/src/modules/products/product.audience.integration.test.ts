import { randomUUID } from "node:crypto";

import type { ProductAudience } from "@outfiqe/utils";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  BrandActivityAction,
  BrandRole,
  ProductStatus,
  UserRole,
} from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import {
  createAdminSession,
  createRoleLimitedStaffSession,
} from "#test/integration/auth-helpers.js";
import { giveBrandBusinessDetails } from "#test/integration/brand-compliance-fixtures.js";
import { makeBrandPickupReady } from "#test/integration/hub-fixtures.js";
import {
  type BrandOwnerSession,
  createBrandOwnerSession,
  createSizeStandard,
  ensureProductType,
} from "#test/integration/product-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const PRODUCTS_PATH = "/api/products";
const BULK_PATH = `${PRODUCTS_PATH}/mine/audience`;
const SUMMARY_PATH = `${PRODUCTS_PATH}/mine/audience-summary`;
const BULK_LIMIT = 50;

type SeedProductOptions = {
  audience?: ProductAudience | null;
  name?: string;
  categoryId?: string;
  isThrift?: boolean;
  status?: ProductStatus;
};

const createCategory = () =>
  prisma.category.create({
    data: { slug: `audience-${randomUUID().slice(0, 8)}`, name: "Audience Category" },
  });

const seedProduct = async (
  brandId: string,
  {
    audience = null,
    name = `Audience Fixture ${randomUUID().slice(0, 6)}`,
    categoryId,
    isThrift = false,
    status = ProductStatus.APPROVED,
  }: SeedProductOptions = {},
) =>
  prisma.product.create({
    data: {
      brandId,
      name,
      price: 1_000,
      productTypeId: await ensureProductType(),
      status,
      audience,
      isThrift,
      categories: categoryId ? { connect: { id: categoryId } } : undefined,
      sizes: { create: [{ label: "M", stock: 1, inStock: true, sortOrder: 0 }] },
    },
  });

const seedOneOfEachAudience = async (brandId: string, options: SeedProductOptions = {}) => ({
  women: await seedProduct(brandId, { ...options, audience: "WOMEN" }),
  men: await seedProduct(brandId, { ...options, audience: "MEN" }),
  unisex: await seedProduct(brandId, { ...options, audience: "UNISEX" }),
  unlabelled: await seedProduct(brandId, { ...options, audience: null }),
});

const browse = (query: Record<string, string | number>) =>
  request(testApp).get(PRODUCTS_PATH).query(query);

const idsIn = (response: { body: { data: { products: { id: string }[] } } }): string[] =>
  response.body.data.products.map(({ id }) => id).sort();

const sortedIds = (...products: { id: string }[]): string[] => products.map(({ id }) => id).sort();

const bulkLabel = (authHeader: string, productIds: string[], audience: ProductAudience) =>
  request(testApp).patch(BULK_PATH).set("Authorization", authHeader).send({ productIds, audience });

const storedAudiences = async (...products: { id: string }[]) => {
  const rows = await prisma.product.findMany({
    where: { id: { in: products.map(({ id }) => id) } },
    select: { id: true, audience: true },
  });
  return new Map(rows.map(({ id, audience }) => [id, audience]));
};

const createBrandStaffHeader = async (brandId: string) => {
  const session = await createBrandOwnerSession();
  await prisma.brandMembership.update({
    where: { userId_brandId: { userId: session.userId, brandId: session.brandId } },
    data: { brandId, role: BrandRole.STAFF },
  });
  return session.authHeader;
};

describe("GET /api/products?audience", () => {
  it.each([
    ["women", ["women", "unisex"]],
    ["men", ["men", "unisex"]],
    ["unisex", ["unisex"]],
  ] as const)("shows the matching labels for %s and hides unlabelled", async (param, shown) => {
    const { brandId } = await createBrandOwnerSession();
    const seeded = await seedOneOfEachAudience(brandId);

    const response = await browse({ audience: param });

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(idsIn(response)).toEqual(sortedIds(...shown.map((key) => seeded[key])));
    expect(response.body.data.total).toBe(shown.length);
  });

  it("keeps unlabelled products when no audience is picked", async () => {
    const { brandId } = await createBrandOwnerSession();
    const seeded = await seedOneOfEachAudience(brandId);

    const response = await browse({});

    expect(idsIn(response)).toEqual(sortedIds(...Object.values(seeded)));
    const unlabelled = response.body.data.products.find(
      ({ id }: { id: string }) => id === seeded.unlabelled.id,
    );
    expect(unlabelled.audience).toBeNull();
  });

  it("refuses a value outside the list", async () => {
    const response = await browse({ audience: "kids" });

    expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
  });

  it("combines with the category, type and thrift filters", async () => {
    const { brandId } = await createBrandOwnerSession();
    const category = await createCategory();
    const wanted = await seedProduct(brandId, {
      audience: "WOMEN",
      categoryId: category.id,
      isThrift: true,
    });
    await seedProduct(brandId, { audience: "MEN", categoryId: category.id, isThrift: true });
    await seedProduct(brandId, { audience: "WOMEN", categoryId: category.id });
    await seedProduct(brandId, { audience: "WOMEN", isThrift: true });

    const response = await browse({
      audience: "women",
      category: category.slug,
      type: "tops",
      thrift: "true",
    });

    expect(idsIn(response)).toEqual(sortedIds(wanted));
  });

  it.each(["trending", "new-arrivals", "on-sale"])("applies to the %s sort", async (sort) => {
    const { brandId, userId } = await createBrandOwnerSession();
    const seeded = await seedOneOfEachAudience(brandId);
    await prisma.productDiscount.createMany({
      data: Object.values(seeded).map(({ id }) => ({
        productId: id,
        discountType: "PERCENT",
        percentBasisPoints: 1_000,
        startsAt: new Date(0),
        createdById: userId,
      })),
    });

    const response = await browse({ audience: "men", sort });

    expect(idsIn(response)).toEqual(sortedIds(seeded.men, seeded.unisex));
  });

  it("applies to text search", async () => {
    const { brandId } = await createBrandOwnerSession();
    const seeded = await seedOneOfEachAudience(brandId, { name: "Corduroy Overshirt" });

    const filtered = await browse({ q: "corduroy", audience: "women" });
    const unfiltered = await browse({ q: "corduroy" });

    expect(idsIn(filtered)).toEqual(sortedIds(seeded.women, seeded.unisex));
    expect(filtered.body.data.total).toBe(2);
    expect(unfiltered.body.data.total).toBe(4);
  });

  it.each<Record<string, string>>([{}, { q: "corduroy" }])(
    "pages through only the matching products %o",
    async (query) => {
      const { brandId } = await createBrandOwnerSession();
      const seeded = await seedOneOfEachAudience(brandId, { name: "Corduroy Overshirt" });

      const first = await browse({ ...query, audience: "women", limit: 1 });
      const second = await browse({
        ...query,
        audience: "women",
        limit: 1,
        cursor: first.body.data.nextCursor,
      });

      expect([...idsIn(first), ...idsIn(second)].sort()).toEqual(
        sortedIds(seeded.women, seeded.unisex),
      );
      expect(second.body.data.nextCursor).toBeNull();
    },
  );
});

describe("POST and PATCH /api/products audience", () => {
  const buildCreateBody = async (session: BrandOwnerSession) => {
    await makeBrandPickupReady(session.brandId);
    await giveBrandBusinessDetails(session.brandId);
    await ensureProductType();
    const { sizeStandardId, standardLabelId } = await createSizeStandard(session.brandId);
    const category = await createCategory();
    return {
      name: "Labelled Jacket",
      price: 3_200,
      type: "tops",
      categories: [category.slug],
      sizeStandardId,
      sizes: [{ standardLabelId, stock: 1 }],
    };
  };

  it("requires it on create, then lets it change but not be removed", async () => {
    const session = await createBrandOwnerSession();
    const body = await buildCreateBody(session);
    const send = (payload: object) =>
      request(testApp).post(PRODUCTS_PATH).set("Authorization", session.authHeader).send(payload);

    const refused = await send(body);
    const created = await send({ ...body, audience: "WOMEN" });
    const patch = (payload: object) =>
      request(testApp)
        .patch(`${PRODUCTS_PATH}/${created.body.data.id}`)
        .set("Authorization", session.authHeader)
        .send(payload);
    const changed = await patch({ audience: "UNISEX" });
    const removed = await patch({ audience: null });

    expect(refused.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(created.body.data.audience).toBe("WOMEN");
    expect(changed.body.data.audience).toBe("UNISEX");
    expect(removed.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
  });
});

describe("brand labelling of its own products", () => {
  it("counts and lists only its live unlabelled products", async () => {
    const { brandId, authHeader } = await createBrandOwnerSession();
    const otherBrand = await createBrandOwnerSession();
    const seeded = await seedOneOfEachAudience(brandId);
    const removed = await seedProduct(brandId);
    await prisma.product.update({ where: { id: removed.id }, data: { deletedAt: new Date() } });
    await seedProduct(otherBrand.brandId);

    const summary = await request(testApp).get(SUMMARY_PATH).set("Authorization", authHeader);
    const listed = await request(testApp)
      .get(`${PRODUCTS_PATH}/mine`)
      .query({ isUnlabelled: "true" })
      .set("Authorization", authHeader);

    expect(summary.body.data).toEqual({ unlabelledCount: 1 });
    expect(idsIn(listed)).toEqual(sortedIds(seeded.unlabelled));
  });

  it("labels several at once and records activity only for the ones that changed", async () => {
    const { brandId, authHeader } = await createBrandOwnerSession();
    const { women, men, unlabelled } = await seedOneOfEachAudience(brandId);

    const response = await bulkLabel(authHeader, [women.id, men.id, unlabelled.id], "WOMEN");

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data).toEqual({ updatedCount: 3 });
    expect([...(await storedAudiences(women, men, unlabelled)).values()]).toEqual([
      "WOMEN",
      "WOMEN",
      "WOMEN",
    ]);
    const entries = await prisma.brandActivityLog.findMany({
      where: { brandId, action: BrandActivityAction.PRODUCT_UPDATED },
      select: { targetId: true },
    });
    expect(entries.map(({ targetId }) => targetId).sort()).toEqual(sortedIds(men, unlabelled));
  });

  it.each(["another brand's", "a deleted", "an unknown"])(
    "changes nothing when one id is %s product",
    async (kind) => {
      const { brandId, authHeader } = await createBrandOwnerSession();
      const otherBrand = await createBrandOwnerSession();
      const own = await seedProduct(brandId);
      const foreign = await seedProduct(otherBrand.brandId);
      const removed = await seedProduct(brandId);
      await prisma.product.update({ where: { id: removed.id }, data: { deletedAt: new Date() } });
      const badIdByKind: Record<string, string> = {
        "another brand's": foreign.id,
        "a deleted": removed.id,
        "an unknown": randomUUID(),
      };

      const response = await bulkLabel(authHeader, [own.id, badIdByKind[kind] ?? ""], "MEN");

      expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
      expect([...(await storedAudiences(own, foreign, removed)).values()]).toEqual([
        null,
        null,
        null,
      ]);
    },
  );

  it("refuses more than fifty products", async () => {
    const { authHeader } = await createBrandOwnerSession();
    const productIds = Array.from({ length: BULK_LIMIT + 1 }, () => randomUUID());

    const response = await bulkLabel(authHeader, productIds, "MEN");

    expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
  });

  it("refuses staff without the permission and people without a brand", async () => {
    const { brandId } = await createBrandOwnerSession();
    const product = await seedProduct(brandId);
    const staffHeader = await createBrandStaffHeader(brandId);
    const { userId } = await createBrandOwnerSession();
    const { accessToken } = generateTokenpair({ sub: userId, role: UserRole.CUSTOMER });

    const asStaff = await bulkLabel(staffHeader, [product.id], "MEN");
    const asCustomer = await bulkLabel(`Bearer ${accessToken}`, [product.id], "MEN");

    expect(asStaff.status).toBe(HTTP_STATUS.FORBIDDEN);
    expect(asCustomer.status).toBe(HTTP_STATUS.FORBIDDEN);
    expect((await storedAudiences(product)).get(product.id)).toBeNull();
  });
});

describe("Outfiqe staff labelling", () => {
  const staffLabel = (authHeader: string, productId: string, audience: ProductAudience) =>
    request(testApp)
      .patch(`${PRODUCTS_PATH}/${productId}/audience`)
      .set("Authorization", authHeader)
      .send({ audience });

  it("labels a product of any status, audits it and lists what is still unlabelled", async () => {
    const admin = await createAdminSession();
    const { brandId } = await createBrandOwnerSession();
    const rejected = await seedProduct(brandId, { status: ProductStatus.REJECTED });
    const pending = await seedProduct(brandId, { status: ProductStatus.PENDING });
    await seedProduct(brandId, { status: ProductStatus.PENDING, audience: "MEN" });

    const response = await staffLabel(admin.authHeader, rejected.id, "UNISEX");
    const unlabelled = await request(testApp)
      .get(`${PRODUCTS_PATH}/review`)
      .query({ isUnlabelled: "true" })
      .set("Authorization", admin.authHeader);

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data).toMatchObject({
      id: rejected.id,
      audience: "UNISEX",
      status: ProductStatus.REJECTED,
      categories: [],
      totalStock: 1,
    });
    expect(idsIn(unlabelled)).toEqual(sortedIds(pending));
    expect(
      await prisma.platformAuditLog.count({
        where: { action: PLATFORM_AUDIT_ACTION.PRODUCT_AUDIENCE_CHANGED, targetId: rejected.id },
      }),
    ).toBe(1);
  });

  it("refuses staff without catalogue access, brands and unknown products", async () => {
    const admin = await createAdminSession();
    const reader = await createRoleLimitedStaffSession("platform:catalog:read");
    const brand = await createBrandOwnerSession();
    const product = await seedProduct(brand.brandId);

    const asReader = await staffLabel(reader.authHeader, product.id, "MEN");
    const asBrand = await staffLabel(brand.authHeader, product.id, "MEN");
    const unknown = await staffLabel(admin.authHeader, randomUUID(), "MEN");

    expect(asReader.status).toBe(HTTP_STATUS.FORBIDDEN);
    expect(asBrand.status).toBe(HTTP_STATUS.FORBIDDEN);
    expect(unknown.status).toBe(HTTP_STATUS.NOT_FOUND);
    expect((await storedAudiences(product)).get(product.id)).toBeNull();
  });
});
