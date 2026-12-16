import logger from "#lib/winston.utils.js";

import {
  BRAND_ACTIVITY_RETENTION_BATCH_SIZE,
  BRAND_ACTIVITY_RETENTION_DAYS,
  BRAND_ACTIVITY_RETENTION_MAX_BATCHES,
} from "./brand-activity.constants.js";
import { brandActivityRepository } from "./brand-activity.repository.js";

export const runBrandActivityRetentionSweep = async (): Promise<{ deleted: number }> => {
  let deleted = 0;

  for (let batch = 0; batch < BRAND_ACTIVITY_RETENTION_MAX_BATCHES; batch += 1) {
    const deletedInBatch = await brandActivityRepository.deleteExpiredBatch(
      BRAND_ACTIVITY_RETENTION_DAYS,
      BRAND_ACTIVITY_RETENTION_BATCH_SIZE,
    );
    deleted += deletedInBatch;
    if (deletedInBatch < BRAND_ACTIVITY_RETENTION_BATCH_SIZE) break;
  }

  if (deleted > 0) logger.info(`Brand activity retention sweep deleted ${deleted} old entries`);
  return { deleted };
};
