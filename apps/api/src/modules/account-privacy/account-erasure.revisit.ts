import { AccountErasureStatus } from "#generated/prisma/enums.js";

import { eraseBuildParticipation } from "./account-erasure.builds.js";
import { reconcileDeferrals } from "./account-erasure.deferrals.js";
import { deleteQueuedFiles } from "./account-erasure.files.js";
import { erasePosts } from "./account-erasure.posts.js";
import { accountErasureRepository } from "./account-erasure.repository.js";
import { ERASURE_STEP_RESULT, type ErasureStepResult } from "./account-privacy.constants.js";

const NOTHING = 0;

export const revisitDeferredContent = async (target: {
  userId: string;
  closureRequestId: string;
}): Promise<ErasureStepResult> => {
  await erasePosts(target);
  await eraseBuildParticipation(target);
  const unresolvedCount = await reconcileDeferrals(target.userId, target.closureRequestId);
  await deleteQueuedFiles(target.closureRequestId);
  if (unresolvedCount === NOTHING) return ERASURE_STEP_RESULT.DONE;

  await accountErasureRepository.setErasureStatus(
    target.closureRequestId,
    AccountErasureStatus.PARTIALLY_COMPLETED,
  );
  return ERASURE_STEP_RESULT.WAITING;
};
