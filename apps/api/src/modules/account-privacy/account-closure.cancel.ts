import { prisma } from "#db/prisma.js";
import { AccountClosureStatus } from "#generated/prisma/enums.js";
import { commissionRepository } from "#modules/commissions/commission.repository.js";

import { accountClosureRepository } from "./account-closure.repository.js";

export const cancelPendingRequest = (
  where: { id: string } | { userId: string },
  { resolvedById, resolutionNote }: { resolvedById: string; resolutionNote: string | null },
): Promise<boolean> =>
  prisma.$transaction(async (tx) => {
    const pending = await accountClosureRepository.findPendingRequestId(where, tx);
    if (!pending) return false;

    const wasPending = await accountClosureRepository.resolvePending(
      { id: pending.id },
      { status: AccountClosureStatus.CANCELLED, resolvedById, resolutionNote },
      tx,
    );
    if (!wasPending) return false;

    await commissionRepository.releaseHeldForClosureRequest(tx, pending.id);
    return true;
  });
