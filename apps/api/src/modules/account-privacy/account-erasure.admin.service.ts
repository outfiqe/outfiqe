import { prisma } from "#db/prisma.js";
import { AccountErasureStatus } from "#generated/prisma/enums.js";

import { ERASURE_MAX_STEP_ATTEMPTS } from "./account-privacy.constants.js";
import { accountPrivacyErrors } from "./account-privacy.errors.js";

const NOTHING = 0;

export const accountErasureAdminService = {
  async getProgress(requestId: string) {
    const request = await prisma.accountClosureRequest.findUnique({
      where: { id: requestId },
      select: {
        id: true,
        erasureStatus: true,
        erasureClaimedAt: true,
        erasureSteps: {
          orderBy: { createdAt: "asc" },
          select: {
            step: true,
            doneAt: true,
            attempts: true,
            lastError: true,
            nextAttemptAt: true,
            alertedAt: true,
          },
        },
        deferrals: {
          orderBy: { deferredAt: "asc" },
          select: {
            targetType: true,
            targetId: true,
            reason: true,
            deferredAt: true,
            lastCheckedAt: true,
            resolvedAt: true,
            resolution: true,
          },
        },
        externalDeletions: {
          select: { service: true, status: true, attempts: true, lastError: true, doneAt: true },
        },
      },
    });
    if (!request) throw accountPrivacyErrors.requestNotFound();
    if (!request.erasureClaimedAt) throw accountPrivacyErrors.erasureNotStarted();
    return request;
  },

  async retryStuckSteps(requestId: string): Promise<number> {
    const { erasureStatus } = await this.getProgress(requestId);
    if (erasureStatus !== AccountErasureStatus.FAILED) return NOTHING;
    return prisma.$transaction(async (tx) => {
      const { count } = await tx.accountErasureStep.updateMany({
        where: {
          closureRequestId: requestId,
          doneAt: null,
          attempts: { gte: ERASURE_MAX_STEP_ATTEMPTS },
        },
        data: { attempts: NOTHING, nextAttemptAt: null, alertedAt: null, lastError: null },
      });
      await tx.accountClosureRequest.update({
        where: { id: requestId },
        data: { erasureStatus: AccountErasureStatus.IN_PROGRESS },
      });
      return count;
    });
  },

  async readIdentityRecord(userId: string) {
    const record = await prisma.closedAccountIdentity.findUnique({
      where: { userId },
      select: {
        userId: true,
        closureRequestId: true,
        name: true,
        email: true,
        phone: true,
        capturedAt: true,
        purgeAfter: true,
      },
    });
    if (!record) throw accountPrivacyErrors.identityRecordNotFound();
    return record;
  },
};
