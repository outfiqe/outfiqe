import type { ImageAssetRecord, QualityTier } from "@outfiqe/image-pipeline";
import { computeChecksum } from "@outfiqe/image-pipeline";

import logger from "#lib/winston.utils.js";
import { describeError } from "#redis/redis.utils.js";

import { imageProcessingErrors } from "./image-processing.errors.js";
import { computePerceptualHash } from "./image-processing.perceptual-hash.js";
import { enqueueImageProcessingJob } from "./image-processing.queue.js";
import {
  type AssetShapeRow,
  imageProcessingRepository,
  type OwnedPhotoSource,
  prismaImageAssetRepository,
} from "./image-processing.repository.js";
import { imageOutputStorageAdapter, imageTempStorageAdapter } from "./image-processing.storage.js";
import type {
  PublicImageAsset,
  PublicImageVariant,
  UploadedImageAsset,
} from "./image-processing.types.js";
import type { UploaderProfile } from "./image-processing.utils.js";
import {
  collectOutputStorageKeys,
  readImagePixelSize,
  resolvePriorityTier,
} from "./image-processing.utils.js";

export type SubmitUploadInput = {
  ownerId: string;
  uploader: UploaderProfile;
  tempStorageKey: string;
  qualityTier: QualityTier;
  sourceUrl?: string;
};

export type SubmitUploadForOwnerInput = {
  ownerId: string;
  tempStorageKey: string;
  qualityTier: QualityTier;
  sourceUrl?: string;
};

const discardTempUpload = async (tempStorageKey: string): Promise<void> => {
  await imageTempStorageAdapter.delete(tempStorageKey).catch((deleteError: unknown) => {
    logger.warn(`Temp upload "${tempStorageKey}" was not deleted: ${describeError(deleteError)}`);
  });
};

const computePerceptualHashOrNull = async (imageBuffer: Buffer): Promise<bigint | null> => {
  try {
    return await computePerceptualHash(imageBuffer);
  } catch (hashError) {
    logger.warn(`Perceptual hash was not computed: ${describeError(hashError)}`);
    return null;
  }
};

export const imageProcessingService = {
  assertImageReadable: readImagePixelSize,

  async submitUpload(input: SubmitUploadInput): Promise<UploadedImageAsset> {
    const { ownerId, uploader, tempStorageKey, qualityTier, sourceUrl = null } = input;

    const uploadedBuffer = await imageTempStorageAdapter.get(tempStorageKey);
    const checksum = computeChecksum(uploadedBuffer);
    const size = await readImagePixelSize(uploadedBuffer);

    const existing = await imageProcessingRepository.findByOwnerAndChecksum(ownerId, checksum);
    if (existing) {
      await imageTempStorageAdapter.delete(tempStorageKey);
      const isMissingShape =
        existing.width === null || existing.height === null || existing.sourceUrl === null;
      const reusable = isMissingShape
        ? await imageProcessingRepository.fillMissingShape(existing.id, { size, sourceUrl })
        : existing;
      return { asset: await toPublicImageAsset(reusable), sourceUrl: reusable.sourceUrl };
    }

    const priorityTier = resolvePriorityTier(uploader);
    const perceptualHash = await computePerceptualHashOrNull(uploadedBuffer);
    const asset = await imageProcessingRepository.create({
      ownerId,
      checksum,
      tempStorageKey,
      priorityTier,
      qualityTier,
      size,
      sourceUrl,
      perceptualHash,
    });

    await enqueueImageProcessingJob({
      assetId: asset.id,
      ownerId,
      checksum,
      tempStorageKey,
      priorityTier,
      qualityTier,
    });

    return { asset: await toPublicImageAsset(asset), sourceUrl: asset.sourceUrl };
  },

  async submitUploadForOwner(input: SubmitUploadForOwnerInput): Promise<UploadedImageAsset> {
    try {
      const uploader = await imageProcessingRepository.findUploaderProfile(input.ownerId);
      return await imageProcessingService.submitUpload({ ...input, uploader });
    } catch (submitError) {
      await discardTempUpload(input.tempStorageKey);
      throw submitError;
    }
  },

  async assertAssetsOwnedBy(assetIds: (string | null)[], ownerId: string): Promise<void> {
    const uniqueAssetIds = [...new Set(assetIds.filter((id): id is string => id !== null))];
    if (uniqueAssetIds.length === 0) return;
    const ownedCount = await imageProcessingRepository.countOwnedByIds(uniqueAssetIds, ownerId);
    if (ownedCount !== uniqueAssetIds.length) {
      throw imageProcessingErrors.imageAssetNotFound();
    }
  },

  async findOwnedPhotoSources(assetIds: string[], ownerId: string): Promise<OwnedPhotoSource[]> {
    const uniqueAssetIds = [...new Set(assetIds)];
    const photoSources = await imageProcessingRepository.findPhotoSourcesByIdsForOwner(
      uniqueAssetIds,
      ownerId,
    );
    if (photoSources.length !== uniqueAssetIds.length) {
      throw imageProcessingErrors.imageAssetNotFound();
    }
    return photoSources;
  },

  async findOwnedAssetShapes(
    assetIds: string[],
    ownerId: string,
  ): Promise<Map<string, AssetShapeRow>> {
    const uniqueAssetIds = [...new Set(assetIds)];
    if (uniqueAssetIds.length === 0) return new Map();
    const shapeRows = await imageProcessingRepository.findShapesByIdsForOwner(
      uniqueAssetIds,
      ownerId,
    );
    if (shapeRows.length !== uniqueAssetIds.length) {
      throw imageProcessingErrors.imageAssetNotFound();
    }
    return new Map(shapeRows.map((shapeRow) => [shapeRow.id, shapeRow]));
  },

  async deleteUnreferencedAssets(assetIds: string[]): Promise<number> {
    if (assetIds.length === 0) return 0;
    const unreferencedAssets = await imageProcessingRepository.findUnreferencedByIds(assetIds);

    let deletedCount = 0;
    for (const asset of unreferencedAssets) {
      const isDeleted = await imageProcessingRepository.deleteIfUnreferenced(asset.id);
      if (!isDeleted) continue;
      deletedCount += 1;
      await deleteStoredFilesUnlessShared(asset);
    }
    return deletedCount;
  },

  async getStatus(assetId: string, ownerId: string): Promise<PublicImageAsset> {
    const asset = await prismaImageAssetRepository.findById(assetId).catch(() => null);
    if (!asset || asset.ownerId !== ownerId) {
      throw imageProcessingErrors.imageAssetNotFound();
    }
    return toPublicImageAsset(asset);
  },
};

const deleteStoredFilesUnlessShared = async (asset: ImageAssetRecord): Promise<void> => {
  const isShared = await imageProcessingRepository.hasOtherAssetWithChecksum(
    asset.id,
    asset.checksum,
  );
  if (isShared) return;

  try {
    await Promise.all([
      ...collectOutputStorageKeys(asset).map((key) => imageOutputStorageAdapter.delete(key)),
      ...(asset.tempFileCleanedUp ? [] : [imageTempStorageAdapter.delete(asset.tempStorageKey)]),
    ]);
  } catch (error) {
    logger.error(`Image asset ${asset.id} files could not be deleted: ${describeError(error)}`);
  }
};

const toPublicImageAsset = async (asset: ImageAssetRecord): Promise<PublicImageAsset> => {
  const { id, status, encodedVariants, thumbnailStorageKey, lqip, errorMessage } = asset;

  const variants: PublicImageVariant[] = await Promise.all(
    (encodedVariants ?? []).map(async ({ width, format, storageKey }) => ({
      width,
      format,
      url: await imageOutputStorageAdapter.getSignedUrl(storageKey),
    })),
  );

  const thumbnailUrl = thumbnailStorageKey
    ? await imageOutputStorageAdapter.getSignedUrl(thumbnailStorageKey)
    : null;

  return { id, status, variants, thumbnailUrl, lqip, errorMessage };
};
