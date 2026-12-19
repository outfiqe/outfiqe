import { randomUUID } from "node:crypto";

import { POST_LAYOUT_ASPECT } from "@outfiqe/utils";

import { prisma } from "#db/prisma.js";
import {
  CreatorStatus,
  FollowTargetType,
  ImageProcessingPriorityTier,
  ImageProcessingQualityTier,
  ImageProcessingStatus,
  LookDiscoveryStatus,
  PostLayout,
  ProductStatus,
  TagReviewStatus,
  UserRole,
} from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import {
  PLATFORM_PERMISSION_CATALOG,
  PLATFORM_PERMISSION_KEYS,
} from "#modules/platform-access/platform-access.constants.js";

import { seedPlatformOrganization } from "./crm-fixtures.js";
import { ensureProductType } from "./product-fixtures.js";
import { uniquePhone } from "./unique-values.js";

export const createCreator = async (name: string, handle: string) =>
  prisma.user.create({
    data: {
      email: `${handle}-${randomUUID()}@outfiqe.test`,
      name,
      handle: `${handle}-${randomUUID().slice(0, 6)}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      isCreator: true,
      creatorStatus: CreatorStatus.APPROVED,
      emailVerified: true,
    },
  });

export const createPlainUser = async (name: string, handle: string) =>
  prisma.user.create({
    data: {
      email: `${handle}-${randomUUID()}@outfiqe.test`,
      name,
      handle: `${handle}-${randomUUID().slice(0, 6)}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      emailVerified: true,
    },
  });

export const createUserWithRole = async (
  name: string,
  handle: string,
  role: UserRole,
  overrides: { isCreator?: boolean; creatorStatus?: CreatorStatus } = {},
) =>
  prisma.user.create({
    data: {
      email: `${handle}-${randomUUID()}@outfiqe.test`,
      name,
      handle: `${handle}-${randomUUID().slice(0, 6)}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      role,
      ...overrides,
    },
  });

const seedPlatformAdminRole = async () => {
  const { organization, adminRole } = await seedPlatformOrganization();
  await prisma.permission.createMany({
    data: PLATFORM_PERMISSION_CATALOG.map((permission) => ({ ...permission })),
    skipDuplicates: true,
  });
  await prisma.rolePermission.createMany({
    data: PLATFORM_PERMISSION_KEYS.map((permissionKey) => ({
      roleId: adminRole.id,
      permissionKey,
    })),
    skipDuplicates: true,
  });
  return { organization, adminRole };
};

export const createContentModerator = async (name: string, handle: string) => {
  const { organization, adminRole } = await seedPlatformAdminRole();
  const moderator = await createUserWithRole(name, handle, UserRole.ADMIN);
  await prisma.membership.create({
    data: {
      organizationId: organization.id,
      userId: moderator.id,
      roleId: adminRole.id,
      status: "ACTIVE",
    },
  });
  return moderator;
};

export const createLook = async (
  creatorId: string,
  caption: string,
  discoveryStatus: LookDiscoveryStatus = LookDiscoveryStatus.ELIGIBLE,
) =>
  prisma.creatorLook.create({
    data: {
      creatorId,
      imageUrl: `https://cdn.outfiqe.test/${randomUUID()}.jpg`,
      caption,
      discoveryStatus,
    },
  });

const createBrand = async (name: string) =>
  prisma.brand.create({
    data: {
      name,
      contactName: "Brand Contact",
      email: `${randomUUID()}@brand.outfiqe.test`,
      phone: uniquePhone(),
      instagram: `@${randomUUID().slice(0, 8)}`,
    },
  });

export const createApprovedProduct = async (name: string, price = 1000) => {
  const brand = await createBrand(`${name} Brand`);
  return prisma.product.create({
    data: {
      brandId: brand.id,
      name,
      price,
      productTypeId: await ensureProductType(),
      status: ProductStatus.APPROVED,
      imageUrl: `https://cdn.outfiqe.test/${randomUUID()}.jpg`,
    },
  });
};

export const createPendingProduct = async (name: string, price = 1000) => {
  const brand = await createBrand(`${name} Brand`);
  return prisma.product.create({
    data: {
      brandId: brand.id,
      name,
      price,
      productTypeId: await ensureProductType(),
      status: ProductStatus.PENDING,
      imageUrl: `https://cdn.outfiqe.test/${randomUUID()}.jpg`,
    },
  });
};

const FIXTURE_PHOTO_HEIGHT = 1600;

export const createImageAsset = async (
  ownerId: string,
  shape: { width: number; height: number; sourceUrl: string } | null = null,
) =>
  prisma.imageProcessingAsset.create({
    data: {
      ownerId,
      ...shape,
      checksum: randomUUID().replace(/-/g, ""),
      priorityTier: ImageProcessingPriorityTier.STANDARD,
      qualityTier: ImageProcessingQualityTier.STANDARD,
      status: ImageProcessingStatus.PENDING,
      tempStorageKey: `temp/${randomUUID()}.jpg`,
    },
  });

export const createUploadedPhoto = async (
  ownerId: string,
  layout: PostLayout = PostLayout.PORTRAIT,
) => {
  const url = `https://cdn.outfiqe.test/${randomUUID()}.jpg`;
  const width = Math.round(FIXTURE_PHOTO_HEIGHT * POST_LAYOUT_ASPECT[layout]);
  const asset = await createImageAsset(ownerId, {
    width,
    height: FIXTURE_PHOTO_HEIGHT,
    sourceUrl: url,
  });
  return { url, imageAssetId: asset.id };
};

export const buildUploadedPhotoFields = async (
  ownerId: string,
  {
    layout = PostLayout.PORTRAIT,
    photoCount = 1,
  }: { layout?: PostLayout; photoCount?: number } = {},
) => {
  const photos = await Promise.all(
    Array.from({ length: photoCount }, () => createUploadedPhoto(ownerId, layout)),
  );
  return {
    imageUrls: photos.map(({ url }) => url),
    imageAssetIds: photos.map(({ imageAssetId }) => imageAssetId),
  };
};

export const tagProduct = async (lookId: string, productId: string, sizeWorn = "M") =>
  prisma.creatorLookProduct.create({
    data: { creatorLookId: lookId, productId, sizeWorn, reviewStatus: TagReviewStatus.APPROVED },
  });

export const followCreator = async (followerId: string, creatorId: string) =>
  prisma.follow.create({
    data: { followerId, followingType: FollowTargetType.USER, followingId: creatorId },
  });

export const authHeaderFor = (userId: string, role: UserRole = UserRole.CUSTOMER) => {
  const { accessToken } = generateTokenpair({ sub: userId, role });
  return `Bearer ${accessToken}`;
};
