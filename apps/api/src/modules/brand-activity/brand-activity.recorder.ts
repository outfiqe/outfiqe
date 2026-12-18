import { prisma } from "#db/prisma.js";
import { BrandActivityAction, BrandActivityOutcome } from "#generated/prisma/enums.js";
import logger from "#lib/winston.utils.js";
import { describeError } from "#redis/redis.utils.js";

import { BRAND_ACTIVITY_TARGET_TYPE } from "./brand-activity.constants.js";
import { brandActivityRepository } from "./brand-activity.repository.js";

type DeniedAccessAttempt = {
  brandId: string;
  userId: string;
  attemptedPermission: string;
};

export const brandActivityRecorder = {
  async recordDeniedAccess({
    brandId,
    userId,
    attemptedPermission,
  }: DeniedAccessAttempt): Promise<void> {
    try {
      await brandActivityRepository.insert(prisma, {
        brandId,
        actor: { userId, ipAddress: null },
        action: BrandActivityAction.PERMISSION_DENIED,
        outcome: BrandActivityOutcome.DENIED,
        attemptedPermission,
        target: { type: BRAND_ACTIVITY_TARGET_TYPE.BRAND, id: brandId },
      });
    } catch (error) {
      logger.error(
        `Brand activity write failed for denied ${attemptedPermission} by ${userId} on brand ${brandId}: ${describeError(error)}`,
      );
    }
  },
};
