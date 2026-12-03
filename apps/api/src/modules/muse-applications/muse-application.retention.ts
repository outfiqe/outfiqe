import { MUSE_APPLICATION_PHOTO_RETENTION_DAYS } from "@outfiqe/utils";
import { subDays } from "date-fns";

import logger from "#lib/winston.utils.js";
import { imageProcessingService } from "#modules/image-processing/image-processing.service.js";
import { describeError } from "#redis/redis.utils.js";

import {
  MUSE_APPLICATION_RETENTION_BATCH_SIZE,
  MUSE_APPLICATION_RETENTION_MAX_BATCHES_PER_SWEEP,
} from "./muse-application.constants.js";
import { museApplicationRepository } from "./muse-application.repository.js";

const NO_PHOTOS = 0;

type RetentionTotals = { removedPhotoCount: number; deletedAssetCount: number };

const removeOneBatchOfExpiredPhotos = async (
  cutoff: Date,
): Promise<{ foundCount: number } & RetentionTotals> => {
  const expiredPhotos = await museApplicationRepository.findExpiredPhotos(
    cutoff,
    MUSE_APPLICATION_RETENTION_BATCH_SIZE,
  );
  if (expiredPhotos.length === NO_PHOTOS) {
    return { foundCount: NO_PHOTOS, removedPhotoCount: NO_PHOTOS, deletedAssetCount: NO_PHOTOS };
  }

  const removedPhotoCount = await museApplicationRepository.deleteExpiredPhotos(
    expiredPhotos.map(({ id }) => id),
    cutoff,
  );
  const imageAssetIds = [
    ...new Set(
      expiredPhotos
        .map(({ imageAssetId }) => imageAssetId)
        .filter((imageAssetId): imageAssetId is string => imageAssetId !== null),
    ),
  ];
  const deletedAssetCount = await imageProcessingService.deleteUnreferencedAssets(imageAssetIds);
  return { foundCount: expiredPhotos.length, removedPhotoCount, deletedAssetCount };
};

export const runMuseApplicationPhotoRetentionSweep = async (): Promise<void> => {
  const cutoff = subDays(new Date(), MUSE_APPLICATION_PHOTO_RETENTION_DAYS);
  const totals: RetentionTotals = { removedPhotoCount: NO_PHOTOS, deletedAssetCount: NO_PHOTOS };

  try {
    for (
      let batchNumber = 0;
      batchNumber < MUSE_APPLICATION_RETENTION_MAX_BATCHES_PER_SWEEP;
      batchNumber += 1
    ) {
      const batch = await removeOneBatchOfExpiredPhotos(cutoff);
      totals.removedPhotoCount += batch.removedPhotoCount;
      totals.deletedAssetCount += batch.deletedAssetCount;
      if (batch.foundCount < MUSE_APPLICATION_RETENTION_BATCH_SIZE) break;
    }
  } catch (error) {
    logger.error(`Muse application photo retention failed: ${describeError(error)}`);
    throw error;
  }

  if (totals.removedPhotoCount > NO_PHOTOS) {
    logger.info(
      `Muse application photos: ${totals.removedPhotoCount} removed, ${totals.deletedAssetCount} stored images deleted`,
    );
  }
};
