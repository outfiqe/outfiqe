import type {
  ImageAssetRecord,
  ImageAssetRepository,
  ImageJobPriorityTier,
  QualityTier,
} from "@outfiqe/image-pipeline";

import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import { ImageProcessingStatus } from "#generated/prisma/enums.js";

import type { ImageAssetShape, ImagePixelSize } from "./image-processing.types.js";
import {
  fromPriorityTier,
  fromQualityTier,
  toImageAssetRecord,
  type UploaderProfile,
} from "./image-processing.utils.js";

export type CreateImageProcessingAssetInput = {
  ownerId: string;
  checksum: string;
  tempStorageKey: string;
  priorityTier: ImageJobPriorityTier;
  qualityTier: QualityTier;
  size: ImagePixelSize;
  sourceUrl: string | null;
  perceptualHash: bigint | null;
};

export type AssetShapeRow = { id: string } & ImageAssetShape;

export type OwnedPhotoSource = {
  id: string;
  checksum: string;
  status: ImageProcessingStatus;
  sourceUrl: string | null;
};

export type StoredImageAsset = ImageAssetRecord & ImageAssetShape;

const NOT_REFERENCED_ANYWHERE = {
  productImages: { none: {} },
  creatorLookImages: { none: {} },
  heroSlides: { none: {} },
  heroSlidePhoneImages: { none: {} },
  outfitPhoto: { is: null },
  collections: { none: {} },
  bannerForBrands: { none: {} },
  avatarForBrands: { none: {} },
  avatarForUsers: { none: {} },
  productReviewImages: { none: {} },
  museApplicationImages: { none: {} },
} as const satisfies Prisma.ImageProcessingAssetWhereInput;

const NO_ASSETS_DELETED = 0;

const toStoredImageAsset = (row: Parameters<typeof toImageAssetRecord>[0]): StoredImageAsset => ({
  ...toImageAssetRecord(row),
  width: row.width,
  height: row.height,
  sourceUrl: row.sourceUrl,
});

export const imageProcessingRepository = {
  async findByOwnerAndChecksum(
    ownerId: string,
    checksum: string,
  ): Promise<StoredImageAsset | null> {
    const row = await prisma.imageProcessingAsset.findUnique({
      where: { ownerId_checksum: { ownerId, checksum } },
    });
    return row ? toStoredImageAsset(row) : null;
  },

  async findByIdForOwner(assetId: string, ownerId: string): Promise<ImageAssetRecord | null> {
    const row = await prisma.imageProcessingAsset.findFirst({ where: { id: assetId, ownerId } });
    return row ? toImageAssetRecord(row) : null;
  },

  async findUploaderProfile(userId: string): Promise<UploaderProfile> {
    return prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { role: true, isCreator: true, creatorStatus: true },
    });
  },

  async countOwnedByIds(assetIds: string[], ownerId: string): Promise<number> {
    return prisma.imageProcessingAsset.count({ where: { id: { in: assetIds }, ownerId } });
  },

  async findPhotoSourcesByIdsForOwner(
    assetIds: string[],
    ownerId: string,
  ): Promise<OwnedPhotoSource[]> {
    return prisma.imageProcessingAsset.findMany({
      where: { id: { in: assetIds }, ownerId },
      select: { id: true, checksum: true, status: true, sourceUrl: true },
    });
  },

  async fillMissingShape(
    assetId: string,
    { size, sourceUrl }: { size: ImagePixelSize; sourceUrl: string | null },
  ): Promise<StoredImageAsset> {
    const { width, height } = size;
    await prisma.imageProcessingAsset.updateMany({
      where: { id: assetId, width: null },
      data: { width, height },
    });
    if (sourceUrl) {
      await prisma.imageProcessingAsset.updateMany({
        where: { id: assetId, sourceUrl: null },
        data: { sourceUrl },
      });
    }
    const row = await prisma.imageProcessingAsset.findUniqueOrThrow({ where: { id: assetId } });
    return toStoredImageAsset(row);
  },

  async findShapesByIdsForOwner(assetIds: string[], ownerId: string): Promise<AssetShapeRow[]> {
    return prisma.imageProcessingAsset.findMany({
      where: { id: { in: assetIds }, ownerId },
      select: { id: true, width: true, height: true, sourceUrl: true },
    });
  },

  async findUnreferencedByIds(assetIds: string[]): Promise<ImageAssetRecord[]> {
    const rows = await prisma.imageProcessingAsset.findMany({
      where: { id: { in: assetIds }, ...NOT_REFERENCED_ANYWHERE },
    });
    return rows.map(toImageAssetRecord);
  },

  async deleteIfUnreferenced(assetId: string): Promise<boolean> {
    const { count } = await prisma.imageProcessingAsset.deleteMany({
      where: { id: assetId, ...NOT_REFERENCED_ANYWHERE },
    });
    return count > NO_ASSETS_DELETED;
  },

  async hasOtherAssetWithChecksum(assetId: string, checksum: string): Promise<boolean> {
    const sibling = await prisma.imageProcessingAsset.findFirst({
      where: { checksum, id: { not: assetId } },
      select: { id: true },
    });
    return sibling !== null;
  },

  async create(input: CreateImageProcessingAssetInput): Promise<StoredImageAsset> {
    const {
      ownerId,
      checksum,
      tempStorageKey,
      priorityTier,
      qualityTier,
      size,
      sourceUrl,
      perceptualHash,
    } = input;
    const row = await prisma.imageProcessingAsset.create({
      data: {
        ownerId,
        checksum,
        tempStorageKey,
        priorityTier: fromPriorityTier(priorityTier),
        qualityTier: fromQualityTier(qualityTier),
        width: size.width,
        height: size.height,
        sourceUrl,
        perceptualHash,
      },
    });
    return toStoredImageAsset(row);
  },
} as const;

export const prismaImageAssetRepository: ImageAssetRepository = {
  async findById(assetId: string): Promise<ImageAssetRecord> {
    const row = await prisma.imageProcessingAsset.findUniqueOrThrow({ where: { id: assetId } });
    return toImageAssetRecord(row);
  },

  async markProcessing(assetId: string): Promise<void> {
    await prisma.imageProcessingAsset.update({
      where: { id: assetId },
      data: { status: ImageProcessingStatus.PROCESSING },
    });
  },

  async markIngestCompleted(assetId: string, originalStorageKey: string): Promise<void> {
    await prisma.imageProcessingAsset.update({
      where: { id: assetId },
      data: { originalStorageKey },
    });
  },

  async markResizeCompleted(assetId, variants): Promise<void> {
    await prisma.imageProcessingAsset.update({
      where: { id: assetId },
      data: { resizedVariants: variants as Prisma.InputJsonValue },
    });
  },

  async markOptimizeCompleted(assetId, variants): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const current = await tx.imageProcessingAsset.findUniqueOrThrow({ where: { id: assetId } });
      await tx.imageProcessingAsset.update({
        where: { id: assetId },
        data: {
          encodedVariants: variants as Prisma.InputJsonValue,
          optimizeCompletedAt: new Date(),
          status: current.thumbnailCompletedAt ? ImageProcessingStatus.COMPLETED : current.status,
        },
      });
    });
  },

  async markThumbnailCompleted(assetId, result): Promise<void> {
    const { thumbnailStorageKey, lqip } = result;
    await prisma.$transaction(async (tx) => {
      const current = await tx.imageProcessingAsset.findUniqueOrThrow({ where: { id: assetId } });
      await tx.imageProcessingAsset.update({
        where: { id: assetId },
        data: {
          thumbnailStorageKey,
          lqip,
          thumbnailCompletedAt: new Date(),
          status: current.optimizeCompletedAt ? ImageProcessingStatus.COMPLETED : current.status,
        },
      });
    });
  },

  async markTempFileCleanedUp(assetId: string): Promise<void> {
    await prisma.imageProcessingAsset.update({
      where: { id: assetId },
      data: { tempFileCleanedUp: true },
    });
  },

  async markFailed(assetId: string, errorMessage: string): Promise<void> {
    await prisma.imageProcessingAsset.update({
      where: { id: assetId },
      data: { status: ImageProcessingStatus.FAILED, errorMessage },
    });
  },
};
