import { randomUUID } from "node:crypto";

import { addDays } from "date-fns/addDays";
import { subDays } from "date-fns/subDays";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import {
  BrandMemberTagAccess,
  BrandTagReviewPolicy,
  CreatorStatus,
  LookCategory,
  LookDiscoveryStatus,
  PolicyDocumentType,
  TagAuthorKind,
  TagReviewStatus,
  UserRole,
} from "#generated/prisma/enums.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { platformSettingsService } from "#modules/platform-settings/platform-settings.service.js";
import { redis } from "#redis/redis.client.js";
import {
  authHeaderFor,
  buildUploadedPhotoFields,
  createApprovedProduct,
  createContentModerator,
  createCreator,
  createImageAsset,
  createLook,
  createPendingProduct,
  createPlainUser,
  createUploadedPhoto,
  createUserWithRole,
  tagProduct,
} from "#test/integration/creator-look-fixtures.js";
import { overrideOutfitSetting } from "#test/integration/outfit-fixtures.js";
import { publishPolicyVersion } from "#test/integration/policy-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

import { NEW_ACCOUNT_AGE_DAYS, NEW_ACCOUNT_POSTS_PER_WINDOW } from "./creator-look.constants.js";

const ESTABLISHED_ACCOUNT_AGE_DAYS = NEW_ACCOUNT_AGE_DAYS + 1;

const postLook = async (
  userId: string,
  overrides: Record<string, unknown> = {},
  role: UserRole = UserRole.CUSTOMER,
) =>
  request(testApp)
    .post("/api/creator-looks")
    .set("Authorization", authHeaderFor(userId, role))
    .send({
      category: LookCategory.OUTFIT,
      ...(await buildUploadedPhotoFields(userId)),
      taggedProducts: [],
      ...overrides,
    });

const ageAccount = (userId: string, ageInDays: number) =>
  prisma.user.update({
    where: { id: userId },
    data: { createdAt: subDays(new Date(), ageInDays) },
  });

beforeEach(async () => {
  await redis.flushdb();
  platformSettingsService.invalidate();
});

describe("POST /api/creator-looks", () => {
  it("creates a look with tagged products and extracted hashtags", async () => {
    const creator = await createCreator("Drop Muse", "post-creator");
    const product = await createApprovedProduct("Denim Jacket");
    const photos = await buildUploadedPhotoFields(creator.id, { photoCount: 2 });
    const [coverUrl] = photos.imageUrls;

    const response = await request(testApp)
      .post("/api/creator-looks")
      .set("Authorization", authHeaderFor(creator.id))
      .send({
        category: LookCategory.OUTFIT,
        ...photos,
        caption: "Loving this #winter #layering fit",
        taggedProducts: [{ productId: product.id, sizeWorn: "M" }],
      });

    expect(response.status).toBe(201);
    expect(response.body.data.taggedProducts).toHaveLength(1);
    expect(response.body.data.imageUrl).toBe(coverUrl);

    const hashtags = await prisma.creatorLookHashtag.findMany({
      where: { creatorLookId: response.body.data.id },
    });
    expect(hashtags.map((row) => row.tag).sort()).toEqual(["layering", "winter"]);

    const ownDetail = await request(testApp)
      .get(`/api/creator-looks/${response.body.data.id}`)
      .set("Authorization", authHeaderFor(creator.id));
    expect(ownDetail.body.data.imageUrls).toEqual(photos.imageUrls);

    const searchResponse = await request(testApp)
      .get("/api/creator-looks/search")
      .query({ q: "Loving this" });
    expect(searchResponse.body.data.posts[0].images).toEqual(photos.imageUrls);
  });

  it("creates a look without a caption", async () => {
    const creator = await createCreator("Captionless Muse", "captionless-creator");

    const response = await request(testApp)
      .post("/api/creator-looks")
      .set("Authorization", authHeaderFor(creator.id))
      .send({
        category: LookCategory.OUTFIT,
        ...(await buildUploadedPhotoFields(creator.id)),
        taggedProducts: [],
      });

    expect(response.status).toBe(201);
    expect(response.body.data.caption).toBeNull();

    const hashtags = await prisma.creatorLookHashtag.findMany({
      where: { creatorLookId: response.body.data.id },
    });
    expect(hashtags).toEqual([]);
  });

  it("defaults to a PORTRAIT layout when none is chosen", async () => {
    const creator = await createCreator("Default Layout Muse", "default-layout-creator");

    const response = await request(testApp)
      .post("/api/creator-looks")
      .set("Authorization", authHeaderFor(creator.id))
      .send({
        category: LookCategory.OUTFIT,
        ...(await buildUploadedPhotoFields(creator.id)),
        taggedProducts: [],
      });

    expect(response.status).toBe(201);
    expect(response.body.data.layout).toBe("PORTRAIT");
  });

  it.each(["PORTRAIT", "SQUARE", "TALL", "LANDSCAPE"] as const)(
    "persists and returns a %s layout chosen at creation",
    async (layout) => {
      const creator = await createCreator(`Layout Muse ${layout}`, `layout-creator-${layout}`);

      const response = await request(testApp)
        .post("/api/creator-looks")
        .set("Authorization", authHeaderFor(creator.id))
        .send({
          category: LookCategory.OUTFIT,
          ...(await buildUploadedPhotoFields(creator.id, { layout })),
          taggedProducts: [],
          layout,
        });

      expect(response.status).toBe(201);
      expect(response.body.data.layout).toBe(layout);

      const stored = await prisma.creatorLook.findUniqueOrThrow({
        where: { id: response.body.data.id },
      });
      expect(stored.layout).toBe(layout);
    },
  );

  it("rejects a layout value outside the closed set", async () => {
    const creator = await createCreator("Invalid Layout Muse", "invalid-layout-creator");

    const response = await request(testApp)
      .post("/api/creator-looks")
      .set("Authorization", authHeaderFor(creator.id))
      .send({
        category: LookCategory.OUTFIT,
        imageUrls: ["https://cdn.outfiqe.test/invalid-layout.jpg"],
        taggedProducts: [],
        layout: "PANORAMA",
      });

    expect(response.status).toBe(422);
  });

  it("links the caller's uploaded image assets to the look's images by position", async () => {
    const creator = await createCreator("Asset Link Muse", "asset-link-creator");
    const photos = await buildUploadedPhotoFields(creator.id, { photoCount: 2 });

    const response = await request(testApp)
      .post("/api/creator-looks")
      .set("Authorization", authHeaderFor(creator.id))
      .send({ category: LookCategory.OUTFIT, ...photos, taggedProducts: [] });

    expect(response.status).toBe(201);
    const images = await prisma.creatorLookImage.findMany({
      where: { creatorLookId: response.body.data.id },
      orderBy: { sortOrder: "asc" },
    });
    expect(images.map((image) => image.imageAssetId)).toEqual(photos.imageAssetIds);
  });

  it("rejects image assets owned by another user", async () => {
    const creator = await createCreator("Asset Owner Muse", "asset-owner-creator");
    const stranger = await createPlainUser("Stranger", "asset-stranger");
    const strangersPhotos = await buildUploadedPhotoFields(stranger.id);

    const response = await request(testApp)
      .post("/api/creator-looks")
      .set("Authorization", authHeaderFor(creator.id))
      .send({ category: LookCategory.OUTFIT, ...strangersPhotos, taggedProducts: [] });

    expect(response.status).toBe(404);
    expect(response.body.code).toBe("IMAGE_ASSET_NOT_FOUND");
  });

  it("rejects a new photo that has no image asset", async () => {
    const creator = await createCreator("No Asset Muse", "no-asset-creator");

    const response = await request(testApp)
      .post("/api/creator-looks")
      .set("Authorization", authHeaderFor(creator.id))
      .send({
        category: LookCategory.OUTFIT,
        imageUrls: ["https://cdn.outfiqe.test/raw.jpg"],
        taggedProducts: [],
      });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("PHOTO_ASSET_REQUIRED");
  });

  it("rejects a photo whose shape does not match the chosen layout", async () => {
    const creator = await createCreator("Wrong Shape Muse", "wrong-shape-creator");
    const squarePhotos = await buildUploadedPhotoFields(creator.id, { layout: "SQUARE" });

    const response = await request(testApp)
      .post("/api/creator-looks")
      .set("Authorization", authHeaderFor(creator.id))
      .send({
        category: LookCategory.OUTFIT,
        ...squarePhotos,
        taggedProducts: [],
        layout: "PORTRAIT",
      });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("PHOTO_SHAPE_MISMATCH");
    expect(response.body.message).toBe("Every photo in a post must match its shape.");
  });

  it("rejects one mismatched photo among otherwise matching ones", async () => {
    const creator = await createCreator("Mixed Shape Muse", "mixed-shape-creator");
    const portraitPhotos = await buildUploadedPhotoFields(creator.id, { photoCount: 2 });
    const squarePhotos = await buildUploadedPhotoFields(creator.id, { layout: "SQUARE" });

    const response = await request(testApp)
      .post("/api/creator-looks")
      .set("Authorization", authHeaderFor(creator.id))
      .send({
        category: LookCategory.OUTFIT,
        imageUrls: [...portraitPhotos.imageUrls, ...squarePhotos.imageUrls],
        imageAssetIds: [...portraitPhotos.imageAssetIds, ...squarePhotos.imageAssetIds],
        taggedProducts: [],
      });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("PHOTO_SHAPE_MISMATCH");
  });

  it("rejects a photo whose asset has no recorded size", async () => {
    const creator = await createCreator("Unknown Size Muse", "unknown-size-creator");
    const sizelessAsset = await createImageAsset(creator.id);
    await prisma.imageProcessingAsset.update({
      where: { id: sizelessAsset.id },
      data: { sourceUrl: "https://cdn.outfiqe.test/sizeless.jpg" },
    });

    const response = await request(testApp)
      .post("/api/creator-looks")
      .set("Authorization", authHeaderFor(creator.id))
      .send({
        category: LookCategory.OUTFIT,
        imageUrls: ["https://cdn.outfiqe.test/sizeless.jpg"],
        imageAssetIds: [sizelessAsset.id],
        taggedProducts: [],
      });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("PHOTO_SHAPE_MISMATCH");
  });

  it("rejects a valid asset id paired with a different url", async () => {
    const creator = await createCreator("Swapped Url Muse", "swapped-url-creator");
    const { imageAssetIds } = await buildUploadedPhotoFields(creator.id);

    const response = await request(testApp)
      .post("/api/creator-looks")
      .set("Authorization", authHeaderFor(creator.id))
      .send({
        category: LookCategory.OUTFIT,
        imageUrls: ["https://elsewhere.example.com/arbitrary.jpg"],
        imageAssetIds,
        taggedProducts: [],
      });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("PHOTO_SOURCE_MISMATCH");
  });

  it("accepts a photo within the shape tolerance", async () => {
    const creator = await createCreator("Near Shape Muse", "near-shape-creator");
    const nearPortraitAsset = await createImageAsset(creator.id, {
      width: 1285,
      height: 1600,
      sourceUrl: "https://cdn.outfiqe.test/near-portrait.jpg",
    });

    const response = await request(testApp)
      .post("/api/creator-looks")
      .set("Authorization", authHeaderFor(creator.id))
      .send({
        category: LookCategory.OUTFIT,
        imageUrls: ["https://cdn.outfiqe.test/near-portrait.jpg"],
        imageAssetIds: [nearPortraitAsset.id],
        taggedProducts: [],
      });

    expect(response.status).toBe(201);
  });

  it("rejects an imageAssetIds list that does not line up with imageUrls", async () => {
    const creator = await createCreator("Asset Mismatch Muse", "asset-mismatch-creator");

    const response = await request(testApp)
      .post("/api/creator-looks")
      .set("Authorization", authHeaderFor(creator.id))
      .send({
        category: LookCategory.OUTFIT,
        imageUrls: ["https://cdn.outfiqe.test/cover.jpg", "https://cdn.outfiqe.test/second.jpg"],
        imageAssetIds: [randomUUID()],
        taggedProducts: [],
      });

    expect(response.status).toBe(422);
  });

  it("lets a member post a look without tags and holds it from discovery while the account is new", async () => {
    const member = await createPlainUser("New Member", "new-member");

    const response = await postLook(member.id, { category: LookCategory.STYLING_IDEA });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      category: LookCategory.STYLING_IDEA,
      discoveryStatus: LookDiscoveryStatus.HELD_NEW_ACCOUNT,
      taggedProducts: [],
    });
    const stored = await prisma.creatorLook.findUniqueOrThrow({
      where: { id: response.body.data.id },
    });
    expect(stored.discoveryHeldAt).not.toBeNull();
  });

  it("makes a member's look eligible for discovery once the account is a week old", async () => {
    const member = await createPlainUser("Settled Member", "settled-member");
    await ageAccount(member.id, ESTABLISHED_ACCOUNT_AGE_DAYS);

    const response = await postLook(member.id);

    expect(response.status).toBe(201);
    expect(response.body.data.discoveryStatus).toBe(LookDiscoveryStatus.ELIGIBLE);
    const stored = await prisma.creatorLook.findUniqueOrThrow({
      where: { id: response.body.data.id },
    });
    expect(stored.discoveryHeldAt).toBeNull();
  });

  it("makes an approved muse's look eligible for discovery immediately", async () => {
    const creator = await createCreator("Fresh Muse", "fresh-muse");

    const response = await postLook(creator.id);

    expect(response.status).toBe(201);
    expect(response.body.data.discoveryStatus).toBe(LookDiscoveryStatus.ELIGIBLE);
  });

  it("holds a member's tag for the brand's review and records it as a member tag", async () => {
    const member = await createPlainUser("Tagging Member", "tagging-member");
    const product = await createApprovedProduct("Member Tagged Jacket");

    const response = await postLook(member.id, {
      taggedProducts: [{ productId: product.id, sizeWorn: "M" }],
    });

    expect(response.status).toBe(201);
    const stored = await prisma.creatorLookProduct.findFirstOrThrow({
      where: { creatorLookId: response.body.data.id },
    });
    expect(stored).toMatchObject({
      reviewStatus: TagReviewStatus.PENDING,
      approvalSource: null,
      taggedAs: TagAuthorKind.MEMBER,
    });
  });

  it("resolves a member's tag like a muse's when the brand says same as muses", async () => {
    const member = await createPlainUser("Open Door Member", "open-door-member");
    const product = await createApprovedProduct("Open Door Jacket");
    await prisma.brand.update({
      where: { id: product.brandId },
      data: {
        tagReviewPolicy: BrandTagReviewPolicy.OPEN,
        memberTagAccess: BrandMemberTagAccess.SAME_AS_MUSES,
      },
    });

    const response = await postLook(member.id, {
      taggedProducts: [{ productId: product.id, sizeWorn: "M" }],
    });

    expect(response.status).toBe(201);
    const stored = await prisma.creatorLookProduct.findFirstOrThrow({
      where: { creatorLookId: response.body.data.id },
    });
    expect(stored).toMatchObject({
      reviewStatus: TagReviewStatus.APPROVED,
      taggedAs: TagAuthorKind.MEMBER,
    });
  });

  it("records a muse's tag as a muse tag", async () => {
    const creator = await createCreator("Tagging Muse", "tagging-muse");
    const product = await createApprovedProduct("Muse Tagged Jacket");

    const response = await postLook(creator.id, {
      taggedProducts: [{ productId: product.id, sizeWorn: "M" }],
    });

    expect(response.status).toBe(201);
    const stored = await prisma.creatorLookProduct.findFirstOrThrow({
      where: { creatorLookId: response.body.data.id },
    });
    expect(stored.taggedAs).toBe(TagAuthorKind.MUSE);
  });

  it("refuses a member's tag on a brand that only lets muses tag, and creates no look", async () => {
    const member = await createPlainUser("Refused Member", "refused-member");
    const product = await createApprovedProduct("Muses Only Jacket");
    await prisma.brand.update({
      where: { id: product.brandId },
      data: { memberTagAccess: BrandMemberTagAccess.MUSES_ONLY },
    });

    const response = await postLook(member.id, {
      taggedProducts: [{ productId: product.id, sizeWorn: "M" }],
    });

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("TAGGING_BRAND_MUSES_ONLY");
    expect(await prisma.creatorLook.count({ where: { creatorId: member.id } })).toBe(0);
  });

  it("still lets a muse tag a brand that only lets muses tag", async () => {
    const creator = await createCreator("Welcome Muse", "welcome-muse");
    const product = await createApprovedProduct("Muses Only Welcome Jacket");
    await prisma.brand.update({
      where: { id: product.brandId },
      data: { memberTagAccess: BrandMemberTagAccess.MUSES_ONLY },
    });

    const response = await postLook(creator.id, {
      taggedProducts: [{ productId: product.id, sizeWorn: "M" }],
    });

    expect(response.status).toBe(201);
  });

  it("requires a category", async () => {
    const member = await createPlainUser("Uncategorised Member", "uncategorised-member");

    const response = await postLook(member.id, { category: undefined });

    expect(response.status).toBe(422);
  });

  it("rejects a category outside the closed set", async () => {
    const member = await createPlainUser("Odd Category Member", "odd-category-member");

    const response = await postLook(member.id, { category: "MEME" });

    expect(response.status).toBe(422);
  });

  it("rejects a platform admin even if their row is already flagged as an approved muse", async () => {
    const corruptedAdmin = await createUserWithRole(
      "Corrupted Admin Muse",
      "corrupted-admin-creator",
      UserRole.ADMIN,
      { isCreator: true, creatorStatus: CreatorStatus.APPROVED },
    );

    const response = await postLook(corruptedAdmin.id, {}, UserRole.ADMIN);

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("ONLY_SHOPPERS_CAN_POST");
  });

  it("rejects a brand owner account", async () => {
    const brandOwner = await createUserWithRole(
      "Brand Owner",
      "brand-owner-poster",
      UserRole.BRAND_OWNER,
    );

    const response = await postLook(brandOwner.id, {}, UserRole.BRAND_OWNER);

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("ONLY_SHOPPERS_CAN_POST");
  });

  it("rejects a member whose email is not verified", async () => {
    const member = await createPlainUser("Unverified Member", "unverified-member");
    await prisma.user.update({ where: { id: member.id }, data: { emailVerified: false } });

    const response = await postLook(member.id);

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("EMAIL_NOT_VERIFIED");
  });

  it("rejects a member whose posting is restricted, and allows them again once it lapses", async () => {
    const member = await createPlainUser("Restricted Member", "restricted-member");
    await prisma.user.update({
      where: { id: member.id },
      data: { postingRestrictedUntil: addDays(new Date(), 1) },
    });

    const blocked = await postLook(member.id);
    await prisma.user.update({
      where: { id: member.id },
      data: { postingRestrictedUntil: subDays(new Date(), 1) },
    });
    const allowed = await postLook(member.id);

    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe("POSTING_RESTRICTED");
    expect(allowed.status).toBe(201);
  });

  it("asks for the community guidelines before the first post and accepts once they are agreed", async () => {
    const guidelines = await publishPolicyVersion(PolicyDocumentType.COMMUNITY_GUIDELINES);
    const member = await createPlainUser("Unacquainted Member", "unacquainted-member");

    const blocked = await postLook(member.id);
    await request(testApp)
      .post("/api/policies/me/acceptances")
      .set("Authorization", authHeaderFor(member.id))
      .send({ versionIds: [guidelines.id] });
    const allowed = await postLook(member.id);

    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe("AGREEMENT_REQUIRED");
    expect(blocked.body.details.pendingDocuments).toMatchObject([
      { documentType: PolicyDocumentType.COMMUNITY_GUIDELINES },
    ]);
    expect(allowed.status).toBe(201);
  });

  it("also asks a muse for the creator terms", async () => {
    const creatorTerms = await publishPolicyVersion(PolicyDocumentType.CREATOR_TERMS);
    const creator = await createCreator("Terms Muse", "terms-muse");

    const blocked = await postLook(creator.id);
    await request(testApp)
      .post("/api/policies/me/acceptances")
      .set("Authorization", authHeaderFor(creator.id))
      .send({ versionIds: [creatorTerms.id] });
    const allowed = await postLook(creator.id);

    expect(blocked.body.code).toBe("AGREEMENT_REQUIRED");
    expect(allowed.status).toBe(201);
  });

  it("stops a new account at its daily limit and counts deleted looks toward it", async () => {
    const member = await createPlainUser("Eager Member", "eager-member");
    const firstLook = await postLook(member.id);
    for (let postNumber = 1; postNumber < NEW_ACCOUNT_POSTS_PER_WINDOW; postNumber++) {
      await postLook(member.id);
    }
    await request(testApp)
      .delete(`/api/creator-looks/${firstLook.body.data.id}`)
      .set("Authorization", authHeaderFor(member.id));

    const overLimit = await postLook(member.id);

    expect(overLimit.status).toBe(429);
    expect(overLimit.body.code).toBe("POSTING_QUOTA_REACHED");
  });

  it("gives an established member a higher daily limit than a new account", async () => {
    const member = await createPlainUser("Regular Member", "regular-member");
    await ageAccount(member.id, ESTABLISHED_ACCOUNT_AGE_DAYS);
    for (let postNumber = 0; postNumber < NEW_ACCOUNT_POSTS_PER_WINDOW; postNumber++) {
      await postLook(member.id);
    }

    const beyondNewAccountLimit = await postLook(member.id);

    expect(beyondNewAccountLimit.status).toBe(201);
  });

  it("only counts looks from the last day toward the daily limit", async () => {
    const member = await createPlainUser("Returning Member", "returning-member");
    await prisma.creatorLook.createMany({
      data: Array.from({ length: NEW_ACCOUNT_POSTS_PER_WINDOW }, () => ({
        creatorId: member.id,
        imageUrl: `https://cdn.outfiqe.test/${randomUUID()}.jpg`,
        createdAt: subDays(new Date(), 2),
      })),
    });

    const response = await postLook(member.id);

    expect(response.status).toBe(201);
  });

  it("rejects tagging a product that isn't approved", async () => {
    const creator = await createCreator("Rejected Tag Muse", "rejected-tag-creator");
    const pendingProduct = await createPendingProduct("Unapproved Hoodie");

    const response = await request(testApp)
      .post("/api/creator-looks")
      .set("Authorization", authHeaderFor(creator.id))
      .send({
        category: LookCategory.OUTFIT,
        imageUrls: ["https://cdn.outfiqe.test/a.jpg"],
        taggedProducts: [{ productId: pendingProduct.id, sizeWorn: "M" }],
      });

    expect(response.status).toBe(404);
  });

  it("rejects tagging a product that doesn't exist", async () => {
    const creator = await createCreator("Nonexistent Tag Muse", "nonexistent-tag-creator");

    const response = await request(testApp)
      .post("/api/creator-looks")
      .set("Authorization", authHeaderFor(creator.id))
      .send({
        category: LookCategory.OUTFIT,
        imageUrls: ["https://cdn.outfiqe.test/a.jpg"],
        taggedProducts: [{ productId: randomUUID(), sizeWorn: "M" }],
      });

    expect(response.status).toBe(404);
  });

  it("requires authentication", async () => {
    const response = await request(testApp)
      .post("/api/creator-looks")
      .send({
        category: LookCategory.OUTFIT,
        imageUrls: ["https://cdn.outfiqe.test/a.jpg"],
        taggedProducts: [],
      });

    expect(response.status).toBe(401);
  });

  it("allows as many tagged products as a build can hold, and no more", async () => {
    const creator = await createCreator("Tag Limit Creator", "tag-limit-creator");
    const products = await Promise.all(
      ["Kurta", "Trousers", "Juttis"].map((name) => createApprovedProduct(name)),
    );
    const postWith = async (taggedProductCount: number) =>
      request(testApp)
        .post("/api/creator-looks")
        .set("Authorization", authHeaderFor(creator.id))
        .send({
          category: LookCategory.OUTFIT,
          ...(await buildUploadedPhotoFields(creator.id)),
          taggedProducts: products
            .slice(0, taggedProductCount)
            .map((product) => ({ productId: product.id, sizeWorn: "M" })),
        });
    await overrideOutfitSetting("outfit.maxItemsPerBoard", 2);

    const overLimit = await postWith(3);
    const atLimit = await postWith(2);
    const limits = await request(testApp).get("/api/creator-looks/limits");

    expect(overLimit.status).toBe(422);
    expect(overLimit.body.code).toBe("TOO_MANY_TAGGED_PRODUCTS");
    expect(atLimit.status).toBe(201);
    expect(limits.body.data).toEqual({ maxTaggedProducts: 2 });
  });

  it("rejects an empty imageUrls array", async () => {
    const creator = await createCreator("Empty Images Muse", "empty-images-creator");

    const response = await request(testApp)
      .post("/api/creator-looks")
      .set("Authorization", authHeaderFor(creator.id))
      .send({ category: LookCategory.OUTFIT, imageUrls: [], taggedProducts: [] });

    expect(response.status).toBe(422);
  });
});

describe("GET /api/creator-looks/:lookId", () => {
  it("returns the owner's own drop detail", async () => {
    const creator = await createCreator("Owner Getter", "owner-getter");
    const product = await createApprovedProduct("Getter Boots");
    const look = await createLook(creator.id, "My own drop");
    await tagProduct(look.id, product.id);

    const response = await request(testApp)
      .get(`/api/creator-looks/${look.id}`)
      .set("Authorization", authHeaderFor(creator.id));

    expect(response.status).toBe(200);
    expect(response.body.data.id).toBe(look.id);
    expect(response.body.data.taggedProducts).toHaveLength(1);
    expect(response.body.data.taggedProducts[0]).toMatchObject({
      reviewStatus: "APPROVED",
      rejectionReason: null,
      rejectionNote: null,
      canReRequest: false,
    });
  });

  it("surfaces a rejected tag's reason, note, and remaining re-request budget to the owner", async () => {
    const creator = await createCreator("Rejected Tag Owner", "rejected-tag-owner");
    const product = await createApprovedProduct("Contested Coat");
    const look = await createLook(creator.id, "Still up, tag under review");
    await prisma.creatorLookProduct.create({
      data: {
        creatorLookId: look.id,
        productId: product.id,
        sizeWorn: "M",
        reviewStatus: TagReviewStatus.REJECTED,
        rejectionReason: "MISREPRESENTS_PRODUCT",
        rejectionNote: "This isn't a current-season colourway.",
        reRequestCount: 3,
      },
    });

    const response = await request(testApp)
      .get(`/api/creator-looks/${look.id}`)
      .set("Authorization", authHeaderFor(creator.id));

    expect(response.status).toBe(200);
    expect(response.body.data.taggedProducts[0]).toMatchObject({
      reviewStatus: "REJECTED",
      rejectionReason: "MISREPRESENTS_PRODUCT",
      rejectionNote: "This isn't a current-season colourway.",
      canReRequest: false,
    });
  });

  it("returns 404 for a drop owned by someone else", async () => {
    const owner = await createCreator("Real Owner", "real-owner");
    const outsider = await createCreator("Outsider Viewer", "outsider-viewer");
    const look = await createLook(owner.id, "Not yours");

    const response = await request(testApp)
      .get(`/api/creator-looks/${look.id}`)
      .set("Authorization", authHeaderFor(outsider.id));

    expect(response.status).toBe(404);
  });

  it("returns 404 for a nonexistent drop", async () => {
    const creator = await createCreator("Missing Drop Viewer", "missing-post-viewer");

    const response = await request(testApp)
      .get(`/api/creator-looks/${randomUUID()}`)
      .set("Authorization", authHeaderFor(creator.id));

    expect(response.status).toBe(404);
  });

  it("requires authentication", async () => {
    const creator = await createCreator("Auth Required Owner", "auth-required-owner");
    const look = await createLook(creator.id, "Needs auth");

    const response = await request(testApp).get(`/api/creator-looks/${look.id}`);

    expect(response.status).toBe(401);
  });
});

describe("PATCH /api/creator-looks/:lookId", () => {
  it("updates a drop's images, caption, and tagged products", async () => {
    const creator = await createCreator("Update Muse", "update-creator");
    const originalProduct = await createApprovedProduct("Original Scarf");
    const newProduct = await createApprovedProduct("New Scarf");
    const look = await createLook(creator.id, "Before edit");
    await tagProduct(look.id, originalProduct.id);
    const updatedPhotos = await buildUploadedPhotoFields(creator.id);

    const response = await request(testApp)
      .patch(`/api/creator-looks/${look.id}`)
      .set("Authorization", authHeaderFor(creator.id))
      .send({
        ...updatedPhotos,
        caption: "After edit #refresh",
        taggedProducts: [{ productId: newProduct.id, sizeWorn: "L" }],
      });

    expect(response.status).toBe(200);
    expect(response.body.data.imageUrl).toBe(updatedPhotos.imageUrls[0]);
    expect(response.body.data.taggedProducts.map((p: { id: string }) => p.id)).toEqual([
      newProduct.id,
    ]);

    const hashtags = await prisma.creatorLookHashtag.findMany({
      where: { creatorLookId: look.id },
    });
    expect(hashtags.map((row) => row.tag)).toEqual(["refresh"]);
  });

  it("lets a member edit a look's caption and category", async () => {
    const member = await createPlainUser("Editing Member", "editing-member");
    const look = await createLook(member.id, "Before edit");
    const photos = await buildUploadedPhotoFields(member.id);

    const response = await request(testApp)
      .patch(`/api/creator-looks/${look.id}`)
      .set("Authorization", authHeaderFor(member.id))
      .send({
        ...photos,
        caption: "After edit",
        category: LookCategory.REVIEW,
        taggedProducts: [],
      });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      category: LookCategory.REVIEW,
      caption: "After edit",
    });
  });

  it("keeps a look's category when an edit leaves it out", async () => {
    const member = await createPlainUser("Quiet Editor", "quiet-editor");
    const created = await postLook(member.id, { category: LookCategory.TREND_TALK });
    const photos = await buildUploadedPhotoFields(member.id);

    const response = await request(testApp)
      .patch(`/api/creator-looks/${created.body.data.id}`)
      .set("Authorization", authHeaderFor(member.id))
      .send({ ...photos, caption: "Edited", taggedProducts: [] });

    expect(response.status).toBe(200);
    expect(response.body.data.category).toBe(LookCategory.TREND_TALK);
  });

  it("lets a member add a tag while editing and holds it for the brand's review", async () => {
    const member = await createPlainUser("Late Tagger", "late-tagger");
    const look = await createLook(member.id, "No tags yet");
    const product = await createApprovedProduct("Late Tag Jacket");
    const photos = await buildUploadedPhotoFields(member.id);

    const response = await request(testApp)
      .patch(`/api/creator-looks/${look.id}`)
      .set("Authorization", authHeaderFor(member.id))
      .send({ ...photos, taggedProducts: [{ productId: product.id, sizeWorn: "M" }] });

    expect(response.status).toBe(200);
    const stored = await prisma.creatorLookProduct.findFirstOrThrow({
      where: { creatorLookId: look.id },
    });
    expect(stored).toMatchObject({
      reviewStatus: TagReviewStatus.PENDING,
      taggedAs: TagAuthorKind.MEMBER,
    });
  });

  it("refuses a member adding a tag for a muses-only brand while editing", async () => {
    const member = await createPlainUser("Blocked Late Tagger", "blocked-late-tagger");
    const look = await createLook(member.id, "No tags yet");
    const product = await createApprovedProduct("Blocked Late Tag Jacket");
    await prisma.brand.update({
      where: { id: product.brandId },
      data: { memberTagAccess: BrandMemberTagAccess.MUSES_ONLY },
    });
    const photos = await buildUploadedPhotoFields(member.id);

    const response = await request(testApp)
      .patch(`/api/creator-looks/${look.id}`)
      .set("Authorization", authHeaderFor(member.id))
      .send({ ...photos, taggedProducts: [{ productId: product.id, sizeWorn: "M" }] });

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("TAGGING_BRAND_MUSES_ONLY");
  });

  it("keeps existing photos without asset ids and links the asset of a newly added one", async () => {
    const creator = await createCreator("Keep Photos Muse", "keep-photos-creator");
    const keptPhoto = await createUploadedPhoto(creator.id);
    const createResponse = await request(testApp)
      .post("/api/creator-looks")
      .set("Authorization", authHeaderFor(creator.id))
      .send({
        category: LookCategory.OUTFIT,
        imageUrls: [keptPhoto.url],
        imageAssetIds: [keptPhoto.imageAssetId],
        taggedProducts: [],
      });
    const addedPhoto = await createUploadedPhoto(creator.id);

    const response = await request(testApp)
      .patch(`/api/creator-looks/${createResponse.body.data.id}`)
      .set("Authorization", authHeaderFor(creator.id))
      .send({
        imageUrls: [keptPhoto.url, addedPhoto.url],
        imageAssetIds: [null, addedPhoto.imageAssetId],
        taggedProducts: [],
      });

    expect(response.status).toBe(200);
    const images = await prisma.creatorLookImage.findMany({
      where: { creatorLookId: createResponse.body.data.id },
      orderBy: { sortOrder: "asc" },
    });
    expect(images.map((image) => image.imageAssetId)).toEqual([
      keptPhoto.imageAssetId,
      addedPhoto.imageAssetId,
    ]);
  });

  it("rejects a newly added photo that does not match the post's layout", async () => {
    const creator = await createCreator("Update Shape Muse", "update-shape-creator");
    const keptPhoto = await createUploadedPhoto(creator.id);
    const createResponse = await request(testApp)
      .post("/api/creator-looks")
      .set("Authorization", authHeaderFor(creator.id))
      .send({
        category: LookCategory.OUTFIT,
        imageUrls: [keptPhoto.url],
        imageAssetIds: [keptPhoto.imageAssetId],
        taggedProducts: [],
      });
    const squarePhoto = await createUploadedPhoto(creator.id, "SQUARE");

    const response = await request(testApp)
      .patch(`/api/creator-looks/${createResponse.body.data.id}`)
      .set("Authorization", authHeaderFor(creator.id))
      .send({
        imageUrls: [keptPhoto.url, squarePhoto.url],
        imageAssetIds: [null, squarePhoto.imageAssetId],
        taggedProducts: [],
      });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("PHOTO_SHAPE_MISMATCH");
  });

  it("rejects a newly added photo that has no image asset", async () => {
    const creator = await createCreator("Update Raw Muse", "update-raw-creator");
    const look = await createLook(creator.id, "Editable");

    const response = await request(testApp)
      .patch(`/api/creator-looks/${look.id}`)
      .set("Authorization", authHeaderFor(creator.id))
      .send({
        imageUrls: [look.imageUrl, "https://cdn.outfiqe.test/raw-extra.jpg"],
        taggedProducts: [],
      });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("PHOTO_ASSET_REQUIRED");
  });

  it("clears the derived hashtags when the caption is omitted from the update", async () => {
    const creator = await createCreator("Caption Clear Muse", "caption-clear-creator");
    const look = await createLook(creator.id, "Had a caption #before");
    await prisma.creatorLookHashtag.create({ data: { creatorLookId: look.id, tag: "before" } });

    const response = await request(testApp)
      .patch(`/api/creator-looks/${look.id}`)
      .set("Authorization", authHeaderFor(creator.id))
      .send({ imageUrls: [look.imageUrl], taggedProducts: [] });

    expect(response.status).toBe(200);

    const hashtags = await prisma.creatorLookHashtag.findMany({
      where: { creatorLookId: look.id },
    });
    expect(hashtags).toEqual([]);
  });

  it("returns 404 for a drop owned by someone else", async () => {
    const owner = await createCreator("Update Real Owner", "update-real-owner");
    const outsider = await createCreator("Update Outsider", "update-outsider");
    const look = await createLook(owner.id, "Protected");

    const response = await request(testApp)
      .patch(`/api/creator-looks/${look.id}`)
      .set("Authorization", authHeaderFor(outsider.id))
      .send({ imageUrls: [look.imageUrl], taggedProducts: [] });

    expect(response.status).toBe(404);
  });

  it("rejects tagging a product that isn't approved", async () => {
    const creator = await createCreator("Update Reject Muse", "update-reject-creator");
    const pendingProduct = await createPendingProduct("Still Pending");
    const look = await createLook(creator.id, "Editable");

    const response = await request(testApp)
      .patch(`/api/creator-looks/${look.id}`)
      .set("Authorization", authHeaderFor(creator.id))
      .send({
        imageUrls: [look.imageUrl],
        taggedProducts: [{ productId: pendingProduct.id, sizeWorn: "M" }],
      });

    expect(response.status).toBe(404);
  });

  it("requires authentication", async () => {
    const response = await request(testApp)
      .patch(`/api/creator-looks/${randomUUID()}`)
      .send({ imageUrls: ["https://cdn.outfiqe.test/x.jpg"], taggedProducts: [] });

    expect(response.status).toBe(401);
  });
});

describe("DELETE /api/creator-looks/:lookId", () => {
  it("soft-deletes the owner's drop", async () => {
    const creator = await createCreator("Delete Muse", "delete-creator");
    const look = await createLook(creator.id, "Going away");

    const response = await request(testApp)
      .delete(`/api/creator-looks/${look.id}`)
      .set("Authorization", authHeaderFor(creator.id));

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ deleted: true });

    const stored = await prisma.creatorLook.findUniqueOrThrow({ where: { id: look.id } });
    expect(stored.deletedAt).not.toBeNull();

    const afterDelete = await request(testApp)
      .get(`/api/creator-looks/${look.id}`)
      .set("Authorization", authHeaderFor(creator.id));
    expect(afterDelete.status).toBe(404);
  });

  it("returns 404 for a drop owned by someone else", async () => {
    const owner = await createCreator("Delete Real Owner", "delete-real-owner");
    const outsider = await createCreator("Delete Outsider", "delete-outsider");
    const look = await createLook(owner.id, "Protected from deletion");

    const response = await request(testApp)
      .delete(`/api/creator-looks/${look.id}`)
      .set("Authorization", authHeaderFor(outsider.id));

    expect(response.status).toBe(404);
  });

  it("returns 404 for a platform admin with no content-moderate permission", async () => {
    const owner = await createCreator("Unmoderated Owner", "unmoderated-owner");
    const bareAdmin = await createUserWithRole("Bare Admin", "bare-admin", UserRole.ADMIN);
    const look = await createLook(owner.id, "Still protected from a bare admin");

    const response = await request(testApp)
      .delete(`/api/creator-looks/${look.id}`)
      .set("Authorization", authHeaderFor(bareAdmin.id, UserRole.ADMIN));

    expect(response.status).toBe(404);
  });

  it("lets a platform moderator delete another muse's drop and logs it", async () => {
    const owner = await createCreator("Moderated Owner", "moderated-owner");
    const moderator = await createContentModerator("Content Moderator", "content-moderator-look");
    const look = await createLook(owner.id, "About to be removed by staff");

    const response = await request(testApp)
      .delete(`/api/creator-looks/${look.id}`)
      .set("Authorization", authHeaderFor(moderator.id, UserRole.ADMIN));

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ deleted: true });

    const stored = await prisma.creatorLook.findUniqueOrThrow({ where: { id: look.id } });
    expect(stored.deletedAt).not.toBeNull();

    const auditLog = await prisma.platformAuditLog.findFirst({
      where: { targetType: "CreatorLook", targetId: look.id },
    });
    expect(auditLog).toMatchObject({
      actorUserId: moderator.id,
      onBehalfOfUserId: owner.id,
      action: PLATFORM_AUDIT_ACTION.CREATOR_LOOK_REMOVED_BY_ADMIN,
    });
  });

  it("requires authentication", async () => {
    const response = await request(testApp).delete(`/api/creator-looks/${randomUUID()}`);

    expect(response.status).toBe(401);
  });
});
