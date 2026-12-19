import { randomUUID } from "node:crypto";

import { subDays } from "date-fns/subDays";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "#db/prisma.js";
import { DomainEvents, eventBus } from "#events/event-bus.js";
import {
  BrandActivityAction,
  BrandRole,
  CreatorStatus,
  FulfilmentStatus,
  PaymentMethod,
  PaymentStatus,
  ProductStatus,
  TagAuthorKind,
  UserRole,
} from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import { brandActivityRepository } from "#modules/brand-activity/brand-activity.repository.js";
import { redis } from "#redis/redis.client.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import { ensureProductType } from "#test/integration/product-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import { uniquePhone } from "#test/integration/unique-values.js";

beforeEach(async () => {
  await redis.flushdb();
});

afterEach(() => {
  vi.restoreAllMocks();
});

const brandOwnerHeader = (userId: string) => {
  const { accessToken } = generateTokenpair({ sub: userId, role: UserRole.BRAND_OWNER });
  return `Bearer ${accessToken}`;
};

const createBrandWithOwner = async () => {
  const brand = await prisma.brand.create({
    data: {
      name: `Brand ${randomUUID().slice(0, 8)}`,
      contactName: "Contact",
      email: `${randomUUID()}@brand.outfiqe.test`,
      phone: uniquePhone(),
      instagram: `@${randomUUID().slice(0, 8)}`,
    },
  });
  const owner = await prisma.user.create({
    data: {
      email: `${randomUUID()}@owner.outfiqe.test`,
      name: "Brand Owner",
      handle: `bo-${randomUUID().slice(0, 8)}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      role: UserRole.BRAND_OWNER,
    },
  });
  await prisma.brandMembership.create({
    data: { userId: owner.id, brandId: brand.id, role: BrandRole.OWNER },
  });
  return { brand, owner };
};

const createCreator = () =>
  prisma.user.create({
    data: {
      email: `${randomUUID()}@creator.outfiqe.test`,
      name: "Muse",
      handle: `cr-${randomUUID().slice(0, 8)}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      isCreator: true,
      creatorStatus: CreatorStatus.APPROVED,
    },
  });

const createProduct = async (brandId: string) =>
  prisma.product.create({
    data: {
      brandId,
      name: "Tagged Item",
      price: 1200,
      productTypeId: await ensureProductType(),
      status: ProductStatus.APPROVED,
      imageUrl: `https://cdn.outfiqe.test/${randomUUID()}.jpg`,
    },
  });

const createTag = async (
  creatorId: string,
  productId: string,
  reviewStatus: "PENDING" | "APPROVED" = "PENDING",
) => {
  const look = await prisma.creatorLook.create({
    data: {
      creatorId,
      imageUrl: `https://cdn.outfiqe.test/${randomUUID()}.jpg`,
      caption: "look",
      taggedProducts: { create: { productId, sizeWorn: "M", reviewStatus } },
    },
    include: { taggedProducts: true },
  });
  const [tag] = look.taggedProducts;
  if (!tag) throw new Error("tag not created");
  return { look, tag };
};

const seedApprovedTag = async (
  creatorId: string,
  brandId: string,
  approval: {
    approvalSource: "BRAND" | "POLICY_OPEN" | "SLA";
    reviewedById?: string;
    reviewedAt?: Date;
  },
) => {
  const product = await createProduct(brandId);
  const { look, tag } = await createTag(creatorId, product.id);
  await prisma.creatorLookProduct.update({
    where: { id: tag.id },
    data: { reviewStatus: "APPROVED", ...approval },
  });
  return { look, tag, product };
};

const seedPendingTag = async () => {
  const [{ brand, owner }, creator] = await Promise.all([createBrandWithOwner(), createCreator()]);
  const product = await createProduct(brand.id);
  const { look, tag } = await createTag(creator.id, product.id);
  return { brand, owner, creator, product, look, tag };
};

const seedMemberTag = async (brandId: string) => {
  const member = await prisma.user.create({
    data: {
      email: `${randomUUID()}@member.outfiqe.test`,
      name: "Member",
      handle: `mb-${randomUUID().slice(0, 8)}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
    },
  });
  const { tag } = await createTag(member.id, (await createProduct(brandId)).id);
  return prisma.creatorLookProduct.update({
    where: { id: tag.id },
    data: { taggedAs: TagAuthorKind.MEMBER },
  });
};

const recordSettledPurchase = async (buyerId: string, productId: string) => {
  const size = await prisma.productSize.create({
    data: { productId, label: "M", stock: 5 },
  });
  await prisma.order.create({
    data: {
      userId: buyerId,
      fullName: "Buyer",
      phone: uniquePhone(),
      address: "1 Test Rd",
      city: "Kathmandu",
      paymentMethod: PaymentMethod.COD,
      paymentStatus: PaymentStatus.PAID,
      fulfilmentStatus: FulfilmentStatus.DELIVERED,
      subtotal: 1200,
      deliveryFee: 0,
      total: 1200,
      items: {
        create: { productId, sizeId: size.id, qty: 1, unitPrice: 1200, listUnitPrice: 1200 },
      },
    },
  });
};

describe("GET /api/tag-reviews", () => {
  it("lists the brand's pending tags and hides other brands'", async () => {
    const mine = await seedPendingTag();
    const theirs = await seedPendingTag();

    const response = await request(testApp)
      .get("/api/tag-reviews")
      .set("Authorization", brandOwnerHeader(mine.owner.id));

    expect(response.status).toBe(200);
    const ids = response.body.data.items.map((item: { id: string }) => item.id);
    expect(ids).toContain(mine.tag.id);
    expect(ids).not.toContain(theirs.tag.id);
  });

  it("filters the queue to member tags or muse tags and shows who tagged", async () => {
    const { brand, owner, tag: museTag } = await seedPendingTag();
    const memberTag = await seedMemberTag(brand.id);
    const list = async (query: string) => {
      const response = await request(testApp)
        .get(`/api/tag-reviews${query}`)
        .set("Authorization", brandOwnerHeader(owner.id));
      return response.body.data.items as { id: string; taggedAs: string }[];
    };

    const everyone = await list("");
    const members = await list("?taggedAs=MEMBER");
    const muses = await list("?taggedAs=MUSE");

    expect(everyone.map(({ id }) => id).sort()).toEqual([memberTag.id, museTag.id].sort());
    expect(members).toEqual([expect.objectContaining({ id: memberTag.id, taggedAs: "MEMBER" })]);
    expect(muses).toEqual([expect.objectContaining({ id: museTag.id, taggedAs: "MUSE" })]);
  });

  it("rejects a taggedAs value it does not know", async () => {
    const { owner } = await seedPendingTag();

    const response = await request(testApp)
      .get("/api/tag-reviews?taggedAs=BOT")
      .set("Authorization", brandOwnerHeader(owner.id));

    expect(response.status).toBe(422);
  });

  it("403s a non-brand-owner", async () => {
    const { accessToken } = generateTokenpair({ sub: randomUUID(), role: UserRole.CUSTOMER });
    const response = await request(testApp)
      .get("/api/tag-reviews")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(response.status).toBe(403);
  });

  it("flags a queue item when the muse bought the product or the brand trusts them", async () => {
    const { brand, owner, creator, product, tag } = await seedPendingTag();
    await recordSettledPurchase(creator.id, product.id);
    await prisma.brandTrustedCreator.create({
      data: { brandId: brand.id, creatorId: creator.id, grantedById: owner.id },
    });

    const response = await request(testApp)
      .get("/api/tag-reviews")
      .set("Authorization", brandOwnerHeader(owner.id));

    const item = response.body.data.items.find((row: { id: string }) => row.id === tag.id);
    expect(item).toMatchObject({ isVerifiedBuyer: true, isTrustedCreator: true });
  });

  it("leaves the signals false for an ordinary pending tag", async () => {
    const { owner, tag } = await seedPendingTag();

    const response = await request(testApp)
      .get("/api/tag-reviews")
      .set("Authorization", brandOwnerHeader(owner.id));

    const item = response.body.data.items.find((row: { id: string }) => row.id === tag.id);
    expect(item).toMatchObject({ isVerifiedBuyer: false, isTrustedCreator: false });
  });
});

describe("GET /api/tag-reviews/pending-count", () => {
  it("counts only this brand's pending tags", async () => {
    const mine = await seedPendingTag();
    await createTag(mine.creator.id, (await createProduct(mine.brand.id)).id);
    await seedPendingTag();

    const response = await request(testApp)
      .get("/api/tag-reviews/pending-count")
      .set("Authorization", brandOwnerHeader(mine.owner.id));

    expect(response.status).toBe(200);
    expect(response.body.data.pendingCount).toBe(2);
  });

  it("splits the pending count by member and muse tags", async () => {
    const mine = await seedPendingTag();
    await seedMemberTag(mine.brand.id);
    await seedMemberTag(mine.brand.id);

    const response = await request(testApp)
      .get("/api/tag-reviews/pending-count")
      .set("Authorization", brandOwnerHeader(mine.owner.id));

    expect(response.body.data).toEqual({
      pendingCount: 3,
      pendingByTaggedAs: { MEMBER: 2, MUSE: 1 },
    });
  });

  it("returns zeros for a brand with nothing waiting", async () => {
    const { owner } = await createBrandWithOwner();

    const response = await request(testApp)
      .get("/api/tag-reviews/pending-count")
      .set("Authorization", brandOwnerHeader(owner.id));

    expect(response.body.data).toEqual({
      pendingCount: 0,
      pendingByTaggedAs: { MEMBER: 0, MUSE: 0 },
    });
  });
});

describe("POST /api/tag-reviews/:id/approve", () => {
  it("approves a pending tag, stamps the reviewer, and fires the events", async () => {
    const publishSpy = vi.spyOn(eventBus, "publish");
    const { owner, creator, product, look, tag } = await seedPendingTag();

    const response = await request(testApp)
      .post(`/api/tag-reviews/${tag.id}/approve`)
      .set("Authorization", brandOwnerHeader(owner.id))
      .send({});

    expect(response.status).toBe(200);
    const stored = await prisma.creatorLookProduct.findUniqueOrThrow({ where: { id: tag.id } });
    expect(stored.reviewStatus).toBe("APPROVED");
    expect(stored.approvalSource).toBe("BRAND");
    expect(stored.reviewedById).toBe(owner.id);
    expect(stored.reviewedAt).toBeInstanceOf(Date);
    expect(
      (await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).wornByCount,
    ).toBe(1);
    expect(publishSpy).toHaveBeenCalledWith(DomainEvents.PRODUCT_TAGGED, {
      lookId: look.id,
      creatorId: creator.id,
      productId: product.id,
    });
    expect(publishSpy).toHaveBeenCalledWith(
      DomainEvents.PRODUCT_TAG_APPROVED,
      expect.objectContaining({ tagId: tag.id, auto: false }),
    );
  });

  it("optionally trusts the muse for that brand", async () => {
    const { brand, owner, creator, tag } = await seedPendingTag();

    await request(testApp)
      .post(`/api/tag-reviews/${tag.id}/approve`)
      .set("Authorization", brandOwnerHeader(owner.id))
      .send({ trustCreator: true });

    const trust = await prisma.brandTrustedCreator.findUnique({
      where: { brandId_creatorId: { brandId: brand.id, creatorId: creator.id } },
    });
    expect(trust?.grantedById).toBe(owner.id);
  });

  it("404s when the tag belongs to another brand", async () => {
    const mine = await createBrandWithOwner();
    const theirs = await seedPendingTag();

    const response = await request(testApp)
      .post(`/api/tag-reviews/${theirs.tag.id}/approve`)
      .set("Authorization", brandOwnerHeader(mine.owner.id))
      .send({});
    expect(response.status).toBe(404);
  });

  it("422s when the tag is already approved", async () => {
    const { owner, creator, product } = await seedPendingTag();
    const { tag } = await createTag(creator.id, product.id, "APPROVED");

    const response = await request(testApp)
      .post(`/api/tag-reviews/${tag.id}/approve`)
      .set("Authorization", brandOwnerHeader(owner.id))
      .send({});
    expect(response.status).toBe(422);
  });
});

describe("POST /api/tag-reviews/:id/reject", () => {
  it("rejects a pending tag with a reason and fires PRODUCT_TAG_REJECTED", async () => {
    const publishSpy = vi.spyOn(eventBus, "publish");
    const { owner, tag } = await seedPendingTag();

    const response = await request(testApp)
      .post(`/api/tag-reviews/${tag.id}/reject`)
      .set("Authorization", brandOwnerHeader(owner.id))
      .send({ reason: "NOT_OUR_PRODUCT", note: "This isn't from our catalogue." });

    expect(response.status).toBe(200);
    const stored = await prisma.creatorLookProduct.findUniqueOrThrow({ where: { id: tag.id } });
    expect(stored.reviewStatus).toBe("REJECTED");
    expect(stored.rejectionReason).toBe("NOT_OUR_PRODUCT");
    expect(stored.rejectionNote).toBe("This isn't from our catalogue.");
    expect(stored.reviewedById).toBe(owner.id);
    expect(publishSpy).toHaveBeenCalledWith(
      DomainEvents.PRODUCT_TAG_REJECTED,
      expect.objectContaining({
        tagId: tag.id,
        reason: "NOT_OUR_PRODUCT",
        note: "This isn't from our catalogue.",
      }),
    );
  });

  it("422s an OTHER rejection with no note", async () => {
    const { owner, tag } = await seedPendingTag();
    const response = await request(testApp)
      .post(`/api/tag-reviews/${tag.id}/reject`)
      .set("Authorization", brandOwnerHeader(owner.id))
      .send({ reason: "OTHER" });
    expect(response.status).toBe(422);
  });

  it("revokes a live tag: fires PRODUCT_TAG_REVOKED and decrements wornBy", async () => {
    const publishSpy = vi.spyOn(eventBus, "publish");
    const { owner, creator, product } = await seedPendingTag();
    const { tag } = await createTag(creator.id, product.id, "APPROVED");
    await prisma.product.update({ where: { id: product.id }, data: { wornByCount: 1 } });

    const response = await request(testApp)
      .post(`/api/tag-reviews/${tag.id}/reject`)
      .set("Authorization", brandOwnerHeader(owner.id))
      .send({ reason: "COUNTERFEIT_SUSPECTED" });

    expect(response.status).toBe(200);
    expect(
      (await prisma.creatorLookProduct.findUniqueOrThrow({ where: { id: tag.id } })).reviewStatus,
    ).toBe("REJECTED");
    expect(
      (await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).wornByCount,
    ).toBe(0);
    expect(publishSpy).toHaveBeenCalledWith(
      DomainEvents.PRODUCT_TAG_REVOKED,
      expect.objectContaining({ tagId: tag.id, reason: "COUNTERFEIT_SUSPECTED", note: null }),
    );
  });
});

describe("Concurrent tag review decisions", () => {
  it("lets only one of a simultaneous approve/reject pair win, and conflicts the other", async () => {
    const { owner, tag } = await seedPendingTag();

    const [approveResponse, rejectResponse] = await Promise.all([
      request(testApp)
        .post(`/api/tag-reviews/${tag.id}/approve`)
        .set("Authorization", brandOwnerHeader(owner.id))
        .send({}),
      request(testApp)
        .post(`/api/tag-reviews/${tag.id}/reject`)
        .set("Authorization", brandOwnerHeader(owner.id))
        .send({ reason: "NOT_OUR_PRODUCT" }),
    ]);

    const statuses = [approveResponse.status, rejectResponse.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const stored = await prisma.creatorLookProduct.findUniqueOrThrow({ where: { id: tag.id } });
    expect(["APPROVED", "REJECTED"]).toContain(stored.reviewStatus);
  });
});

describe("PATCH /api/brands/me tag review policy", () => {
  it("persists the policy without touching existing pending tags", async () => {
    const { owner, tag } = await seedPendingTag();

    const response = await request(testApp)
      .patch("/api/brands/me")
      .set("Authorization", brandOwnerHeader(owner.id))
      .send({ tagReviewPolicy: "OPEN", autoApproveVerifiedBuyers: false });

    expect(response.status).toBe(200);
    expect(response.body.data.brand.tagReviewPolicy).toBe("OPEN");
    expect(response.body.data.brand.autoApproveVerifiedBuyers).toBe(false);
    expect(
      (await prisma.creatorLookProduct.findUniqueOrThrow({ where: { id: tag.id } })).reviewStatus,
    ).toBe("PENDING");
  });
});

describe("PATCH /api/brands/me member tag access", () => {
  it("persists the setting, logs the change and rejects unknown values", async () => {
    const { brand, owner } = await createBrandWithOwner();
    const patch = (body: Record<string, unknown>) =>
      request(testApp)
        .patch("/api/brands/me")
        .set("Authorization", brandOwnerHeader(owner.id))
        .send(body);

    const response = await patch({ memberTagAccess: "SAME_AS_MUSES" });
    const invalid = await patch({ memberTagAccess: "MUSES_ONLY" });

    expect(response.status).toBe(200);
    expect(response.body.data.brand.memberTagAccess).toBe("SAME_AS_MUSES");
    expect(invalid.status).toBe(422);
    const [entry] = await prisma.brandActivityLog.findMany({
      where: { brandId: brand.id, action: BrandActivityAction.BRAND_PROFILE_UPDATED },
    });
    expect(entry?.changes).toMatchObject({
      memberTagAccess: { from: "APPROVAL_REQUIRED", to: "SAME_AS_MUSES" },
    });
  });
});

describe("GET /api/tag-reviews/metrics", () => {
  it("403s a non-platform user", async () => {
    const response = await request(testApp)
      .get("/api/tag-reviews/metrics")
      .set("Authorization", brandOwnerHeader(randomUUID()));
    expect(response.status).toBe(403);
  });

  it("rolls up latency, source mix, rejection mix, stuck queue and reports", async () => {
    const { authHeader } = await createAdminSession();
    const dayMs = 24 * 60 * 60 * 1000;

    const { brand, creator } = await seedPendingTag();
    await prisma.brand.update({
      where: { id: brand.id },
      data: { tagReviewPolicy: "APPROVAL_REQUIRED" },
    });

    const decided = await createTag(creator.id, (await createProduct(brand.id)).id);
    await prisma.creatorLookProduct.update({
      where: { id: decided.tag.id },
      data: {
        reviewStatus: "APPROVED",
        approvalSource: "BRAND",
        reviewedById: creator.id,
        submittedAt: new Date(Date.now() - 4 * 60 * 60 * 1000),
        reviewedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
      },
    });

    const rejected = await createTag(creator.id, (await createProduct(brand.id)).id);
    await prisma.creatorLookProduct.update({
      where: { id: rejected.tag.id },
      data: {
        reviewStatus: "REJECTED",
        rejectionReason: "COUNTERFEIT_SUSPECTED",
        reviewedById: creator.id,
        submittedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
        reviewedAt: new Date(Date.now() - 1 * 60 * 60 * 1000),
      },
    });

    const stale = await createTag(creator.id, (await createProduct(brand.id)).id);
    await prisma.creatorLookProduct.update({
      where: { id: stale.tag.id },
      data: { reviewStatus: "PENDING", submittedAt: new Date(Date.now() - 9 * dayMs) },
    });

    await prisma.tagReviewReport.create({
      data: {
        creatorLookProductId: decided.tag.id,
        source: "PUBLIC_REPORT",
        reason: "MISLEADING",
        status: "OPEN",
      },
    });

    const response = await request(testApp)
      .get("/api/tag-reviews/metrics")
      .set("Authorization", authHeader);

    expect(response.status).toBe(200);
    const { data } = response.body;
    const approvalRequired = data.reviewLatencyByPolicy.find(
      (row: { policy: string }) => row.policy === "APPROVAL_REQUIRED",
    );
    expect(approvalRequired.decidedCount).toBe(2);
    expect(approvalRequired.p50Hours).toBeGreaterThan(0);
    expect(data.approvalSourceMix).toContainEqual({ source: "BRAND", count: 1 });
    expect(data.rejectionReasonMix).toContainEqual({ reason: "COUNTERFEIT_SUSPECTED", count: 1 });
    expect(data.stuckApprovalRequiredCount).toBe(1);
    expect(data.reports.open).toBe(1);
  });

  it("computes a this-week-vs-last-week overview trend from real timestamps", async () => {
    const { authHeader } = await createAdminSession();
    const hourMs = 60 * 60 * 1000;
    const { brand, creator } = await seedPendingTag();

    const approveAt = async (
      hoursAgoApproved: number,
      hoursAgoCreated: number,
      approvalSource: "BRAND" | "SLA",
    ) => {
      const product = await createProduct(brand.id);
      const { look, tag } = await createTag(creator.id, product.id);
      const reviewedAt = new Date(Date.now() - hoursAgoApproved * hourMs);
      await prisma.creatorLook.update({
        where: { id: look.id },
        data: { createdAt: new Date(Date.now() - hoursAgoCreated * hourMs) },
      });
      await prisma.creatorLookProduct.update({
        where: { id: tag.id },
        data: {
          reviewStatus: "APPROVED",
          approvalSource,
          reviewedById: approvalSource === "BRAND" ? creator.id : null,
          submittedAt: reviewedAt,
          reviewedAt,
        },
      });
    };

    await approveAt(9 * 24, 9 * 24 + 6, "BRAND");
    await approveAt(8 * 24, 8 * 24 + 6, "SLA");
    await approveAt(2 * 24, 2 * 24 + 3, "BRAND");
    await approveAt(1 * 24, 1 * 24 + 3, "BRAND");

    await prisma.tagReviewReport.create({
      data: {
        creatorLookProductId: (await seedPendingTag()).tag.id,
        source: "PUBLIC_REPORT",
        reason: "MISLEADING",
        status: "OPEN",
      },
    });

    const response = await request(testApp)
      .get("/api/tag-reviews/metrics")
      .set("Authorization", authHeader);

    expect(response.status).toBe(200);
    const { overview } = response.body.data;

    expect(overview.tagsLive.value).toBe(4);
    expect(overview.tagsLive.previousValue).toBe(2);
    expect(overview.tagsLive.deltaPercent).toBe(100);

    expect(overview.manualReviewRatePercent.value).toBe(100);
    expect(overview.manualReviewRatePercent.previousValue).toBe(50);
    expect(overview.manualReviewRatePercent.deltaPercent).toBe(100);

    expect(overview.medianTimeToLiveHours.value).toBe(3);
    expect(overview.medianTimeToLiveHours.previousValue).toBe(6);
    expect(overview.medianTimeToLiveHours.deltaPercent).toBe(-50);

    expect(overview.openIssues.count).toBeGreaterThanOrEqual(1);
    expect(overview.openIssues.newLast7d).toBeGreaterThanOrEqual(1);
  });

  it("reports no prior-period data as null instead of a false 0% or NaN delta", async () => {
    const { authHeader } = await createAdminSession();

    const response = await request(testApp)
      .get("/api/tag-reviews/metrics")
      .set("Authorization", authHeader);

    expect(response.status).toBe(200);
    const { overview } = response.body.data;

    expect(overview.tagsLive.value).toBe(0);
    expect(overview.tagsLive.previousValue).toBe(0);
    expect(overview.tagsLive.deltaPercent).toBeNull();
    expect(overview.manualReviewRatePercent.value).toBeNull();
    expect(overview.manualReviewRatePercent.deltaPercent).toBeNull();
    expect(overview.medianTimeToLiveHours.value).toBeNull();
    expect(overview.medianTimeToLiveHours.deltaPercent).toBeNull();
  });

  it("counts instant automatic approvals and leaves out tags on deleted looks", async () => {
    const { authHeader } = await createAdminSession();
    const { brand, creator } = await seedPendingTag();

    await seedApprovedTag(creator.id, brand.id, { approvalSource: "POLICY_OPEN" });
    await seedApprovedTag(creator.id, brand.id, {
      approvalSource: "BRAND",
      reviewedById: creator.id,
      reviewedAt: new Date(),
    });
    const { look: deletedLook } = await seedApprovedTag(creator.id, brand.id, {
      approvalSource: "BRAND",
      reviewedById: creator.id,
      reviewedAt: new Date(),
    });
    await prisma.creatorLook.update({
      where: { id: deletedLook.id },
      data: { deletedAt: new Date() },
    });

    const response = await request(testApp)
      .get("/api/tag-reviews/metrics")
      .set("Authorization", authHeader);

    expect(response.status).toBe(200);
    const { overview, waitingCount, approvalSourceMix } = response.body.data;
    expect(overview.tagsLive.value).toBe(2);
    expect(overview.manualReviewRatePercent.value).toBe(50);
    expect(overview.approvedLast7d).toEqual({ total: 2, manual: 1 });
    expect(overview.looksLiveLast7d).toBe(2);
    expect(waitingCount).toBe(1);
    expect(approvalSourceMix).toContainEqual({ source: "BRAND", count: 1 });
  });
});

describe("GET /api/tag-reviews/metrics/tags", () => {
  const listMetricTags = (authHeader: string, query: string) =>
    request(testApp).get(`/api/tag-reviews/metrics/tags?${query}`).set("Authorization", authHeader);

  it("403s a non-platform user", async () => {
    const response = await listMetricTags(brandOwnerHeader(randomUUID()), "view=LIVE");
    expect(response.status).toBe(403);
  });

  it("rejects a view it does not know", async () => {
    const { authHeader } = await createAdminSession();
    const response = await listMetricTags(authHeader, "view=EVERYTHING");
    expect(response.status).toBe(422);
  });

  it("lists exactly the tags behind the live number, with who, what and how", async () => {
    const { authHeader } = await createAdminSession();
    const { brand, creator } = await seedPendingTag();
    const { tag, product, look } = await seedApprovedTag(creator.id, brand.id, {
      approvalSource: "POLICY_OPEN",
    });
    const { look: deletedLook } = await seedApprovedTag(creator.id, brand.id, {
      approvalSource: "POLICY_OPEN",
    });
    await prisma.creatorLook.update({
      where: { id: deletedLook.id },
      data: { deletedAt: new Date() },
    });

    const response = await listMetricTags(authHeader, "view=LIVE");

    expect(response.status).toBe(200);
    const { items, totalCount, nextCursor } = response.body.data;
    expect(totalCount).toBe(1);
    expect(nextCursor).toBeNull();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: tag.id,
      reviewStatus: "APPROVED",
      approvalSource: "POLICY_OPEN",
      reportCount: 0,
      waitHours: 0,
      look: { id: look.id },
      creator: { id: creator.id, handle: creator.handle },
      product: { id: product.id },
      brand: { id: brand.id, name: brand.name },
    });
    expect(items[0].decidedAt).not.toBeNull();
  });

  it("narrows by approval source and rejection reason inside the query", async () => {
    const { authHeader } = await createAdminSession();
    const { brand, creator } = await seedPendingTag();
    await seedApprovedTag(creator.id, brand.id, { approvalSource: "POLICY_OPEN" });
    const { tag: slaTag } = await seedApprovedTag(creator.id, brand.id, {
      approvalSource: "SLA",
      reviewedAt: new Date(),
    });
    const { tag: rejectedTag } = await createTag(creator.id, (await createProduct(brand.id)).id);
    await prisma.creatorLookProduct.update({
      where: { id: rejectedTag.id },
      data: {
        reviewStatus: "REJECTED",
        rejectionReason: "COUNTERFEIT_SUSPECTED",
        reviewedAt: new Date(),
      },
    });

    const bySource = await listMetricTags(authHeader, "view=LIVE&source=SLA");
    const byReason = await listMetricTags(authHeader, "view=REJECTED&reason=NOT_OUR_PRODUCT");

    expect(bySource.body.data.items.map(({ id }: { id: string }) => id)).toEqual([slaTag.id]);
    expect(byReason.body.data.totalCount).toBe(0);
    expect(byReason.body.data.items).toEqual([]);
  });

  it("shows stuck tags only under the review-every-tag policy, longest wait first", async () => {
    const { authHeader } = await createAdminSession();
    const { brand, creator, tag: newestTag } = await seedPendingTag();
    await prisma.brand.update({
      where: { id: brand.id },
      data: { tagReviewPolicy: "APPROVAL_REQUIRED" },
    });
    const { tag: olderTag } = await createTag(creator.id, (await createProduct(brand.id)).id);
    const { tag: oldestTag } = await createTag(creator.id, (await createProduct(brand.id)).id);
    await prisma.creatorLookProduct.update({
      where: { id: olderTag.id },
      data: { submittedAt: subDays(new Date(), 8) },
    });
    await prisma.creatorLookProduct.update({
      where: { id: oldestTag.id },
      data: { submittedAt: subDays(new Date(), 10) },
    });

    const response = await listMetricTags(authHeader, "view=STUCK");

    const stuckTagIds = response.body.data.items.map(({ id }: { id: string }) => id);
    expect(stuckTagIds).toEqual([oldestTag.id, olderTag.id]);
    expect(stuckTagIds).not.toContain(newestTag.id);
    expect(response.body.data.items[0].waitHours).toBeGreaterThanOrEqual(10 * 24);
  });

  it("lists one tag per look for the first-live view, slowest look first", async () => {
    const { authHeader } = await createAdminSession();
    const { brand, creator } = await seedPendingTag();
    const { look: slowLook, tag: slowLookFirstTag } = await seedApprovedTag(creator.id, brand.id, {
      approvalSource: "BRAND",
      reviewedAt: new Date(),
    });
    await prisma.creatorLook.update({
      where: { id: slowLook.id },
      data: { createdAt: subDays(new Date(), 6) },
    });
    await prisma.creatorLookProduct.create({
      data: {
        creatorLookId: slowLook.id,
        productId: (await createProduct(brand.id)).id,
        reviewStatus: "APPROVED",
        approvalSource: "BRAND",
        reviewedAt: new Date(Date.now() + 60_000),
      },
    });
    const { tag: quickTag } = await seedApprovedTag(creator.id, brand.id, {
      approvalSource: "POLICY_OPEN",
    });

    const response = await listMetricTags(authHeader, "view=FIRST_LIVE");

    const { items, totalCount } = response.body.data;
    expect(totalCount).toBe(2);
    expect(items.map(({ id }: { id: string }) => id)).toEqual([slowLookFirstTag.id, quickTag.id]);
    expect(items[0].hoursToGoLive).toBeGreaterThanOrEqual(6 * 24);
  });

  it("walks every page without a gap or a repeat and ignores a broken cursor", async () => {
    const { authHeader } = await createAdminSession();
    const { brand, creator } = await seedPendingTag();
    const seededTagIds = [];
    for (let index = 0; index < 3; index += 1) {
      const { tag } = await seedApprovedTag(creator.id, brand.id, {
        approvalSource: "POLICY_OPEN",
      });
      seededTagIds.push(tag.id);
    }

    const firstPage = await listMetricTags(authHeader, "view=LIVE&limit=2");
    const { items: firstItems, nextCursor } = firstPage.body.data;
    const secondPage = await listMetricTags(authHeader, `view=LIVE&limit=2&cursor=${nextCursor}`);
    const brokenCursorPage = await listMetricTags(authHeader, "view=LIVE&limit=2&cursor=broken");

    const walkedTagIds = [...firstItems, ...secondPage.body.data.items].map(
      ({ id }: { id: string }) => id,
    );
    expect(new Set(walkedTagIds)).toEqual(new Set(seededTagIds));
    expect(walkedTagIds).toHaveLength(seededTagIds.length);
    expect(secondPage.body.data.nextCursor).toBeNull();
    expect(firstPage.body.data.totalCount).toBe(3);
    expect(brokenCursorPage.status).toBe(200);
    expect(brokenCursorPage.body.data.items).toHaveLength(2);
  });
});

describe("brand activity for tag reviews", () => {
  const findEntries = (brandId: string, action: BrandActivityAction) =>
    prisma.brandActivityLog.findMany({ where: { brandId, action } });

  it("records an approval with the tag id and no creator details", async () => {
    const { brand, owner, creator, tag } = await seedPendingTag();

    await request(testApp)
      .post(`/api/tag-reviews/${tag.id}/approve`)
      .set("Authorization", brandOwnerHeader(owner.id))
      .send({ trustCreator: true });

    const [entry] = await findEntries(brand.id, BrandActivityAction.TAG_APPROVED);
    expect(entry).toMatchObject({
      actorUserId: owner.id,
      targetId: tag.id,
      changes: {
        reviewStatus: { from: "PENDING", to: "APPROVED" },
        creatorTrusted: { from: null, to: true },
      },
    });
    expect(JSON.stringify(entry)).not.toContain(creator.id);
  });

  it("records a rejection with its reason but not the free-text note", async () => {
    const { brand, owner, tag } = await seedPendingTag();

    await request(testApp)
      .post(`/api/tag-reviews/${tag.id}/reject`)
      .set("Authorization", brandOwnerHeader(owner.id))
      .send({ reason: "NOT_OUR_PRODUCT", note: "This isn't from our catalogue." });

    const [entry] = await findEntries(brand.id, BrandActivityAction.TAG_REJECTED);
    expect(entry).toMatchObject({
      targetId: tag.id,
      changes: {
        reviewStatus: { from: "PENDING", to: "REJECTED" },
        rejectionReason: { from: null, to: "NOT_OUR_PRODUCT" },
      },
    });
    expect(JSON.stringify(entry?.changes)).not.toContain("catalogue");
  });

  it("leaves the tag pending when the entry cannot be written", async () => {
    const { owner, tag } = await seedPendingTag();
    vi.spyOn(brandActivityRepository, "insert").mockRejectedValueOnce(new Error("log unavailable"));

    const response = await request(testApp)
      .post(`/api/tag-reviews/${tag.id}/approve`)
      .set("Authorization", brandOwnerHeader(owner.id))
      .send({});

    expect(response.status).toBe(500);
    const stored = await prisma.creatorLookProduct.findUniqueOrThrow({ where: { id: tag.id } });
    expect(stored.reviewStatus).toBe("PENDING");
  });

  it("records one entry when an approve and a reject race", async () => {
    const { brand, owner, tag } = await seedPendingTag();
    const header = brandOwnerHeader(owner.id);

    await Promise.all([
      request(testApp)
        .post(`/api/tag-reviews/${tag.id}/approve`)
        .set("Authorization", header)
        .send({}),
      request(testApp)
        .post(`/api/tag-reviews/${tag.id}/reject`)
        .set("Authorization", header)
        .send({ reason: "COUNTERFEIT_SUSPECTED" }),
    ]);

    const decisions = await prisma.brandActivityLog.findMany({
      where: {
        brandId: brand.id,
        action: { in: [BrandActivityAction.TAG_APPROVED, BrandActivityAction.TAG_REJECTED] },
      },
    });
    expect(decisions).toHaveLength(1);
  });
});
