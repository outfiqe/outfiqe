import { prisma } from "#db/prisma.js";
import {
  AccountErasureStatus,
  AccountStatus,
  ExternalDeletionService,
  ExternalDeletionStatus,
} from "#generated/prisma/enums.js";

import { buildErasedEmail } from "./account-erasure.identity.js";

const NOTHING = 0;
const SETTLED_EXTERNAL_STATUSES: ExternalDeletionStatus[] = [
  ExternalDeletionStatus.DONE,
  ExternalDeletionStatus.NOT_APPLICABLE,
];
const EXPECTED_EXTERNAL_SERVICE_COUNT = Object.values(ExternalDeletionService).length;

const findUnmetChecks = async (userId: string, closureRequestId: string): Promise<string[]> => {
  const [user, identityRecordCount, unresolvedDeferralCount, pendingFileCount, settledExternal] =
    await Promise.all([
      prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { email: true, avatarUrl: true, avatarImageAssetId: true, phone: true },
      }),
      prisma.closedAccountIdentity.count({ where: { userId } }),
      prisma.erasureDeferral.count({ where: { closureRequestId, resolvedAt: null } }),
      prisma.fileDeletionQueueEntry.count({ where: { closureRequestId, doneAt: null } }),
      prisma.externalDeletionRequest.count({
        where: { closureRequestId, status: { in: SETTLED_EXTERNAL_STATUSES } },
      }),
    ]);

  const checks: [boolean, string][] = [
    [user.email !== buildErasedEmail(userId), "account email was not replaced"],
    [user.phone !== null, "account phone was not removed"],
    [user.avatarUrl !== null || user.avatarImageAssetId !== null, "profile photo was not removed"],
    [identityRecordCount === NOTHING, "restricted identity record is missing"],
    [unresolvedDeferralCount > NOTHING, "deferred content is still unresolved"],
    [pendingFileCount > NOTHING, "queued files are still waiting for deletion"],
    [settledExternal < EXPECTED_EXTERNAL_SERVICE_COUNT, "outside services are not all settled"],
  ];
  return checks.filter(([isUnmet]) => isUnmet).map(([, description]) => description);
};

export const finalizeErasure = async ({
  userId,
  closureRequestId,
}: {
  userId: string;
  closureRequestId: string;
}): Promise<void> => {
  const unmetChecks = await findUnmetChecks(userId, closureRequestId);
  if (unmetChecks.length > NOTHING) {
    throw new Error(`Erasure cannot be finalized: ${unmetChecks.join("; ")}`);
  }
  await prisma.$transaction(async (tx) => {
    await tx.user.updateMany({
      where: { id: userId, accountStatus: AccountStatus.ERASURE_PENDING },
      data: { accountStatus: AccountStatus.ERASED },
    });
    await tx.accountClosureRequest.update({
      where: { id: closureRequestId },
      data: { erasureStatus: AccountErasureStatus.COMPLETED },
    });
  });
};
