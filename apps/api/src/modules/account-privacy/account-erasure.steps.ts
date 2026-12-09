import { WEB_REVALIDATE_TAGS } from "@outfiqe/utils";

import { AccountErasureStepName } from "#generated/prisma/enums.js";
import { revalidateWebCache } from "#lib/web-cache.utils.js";

import { eraseBuildParticipation } from "./account-erasure.builds.js";
import { eraseComments } from "./account-erasure.comments.js";
import { requestExternalDeletions } from "./account-erasure.external.js";
import { deleteQueuedFiles } from "./account-erasure.files.js";
import { finalizeErasure } from "./account-erasure.finalize.js";
import { anonymiseAccountIdentity } from "./account-erasure.identity.js";
import { erasePersonalExtras } from "./account-erasure.personal-extras.js";
import { erasePosts } from "./account-erasure.posts.js";
import { eraseReviewImages } from "./account-erasure.reviews.js";
import { revisitDeferredContent } from "./account-erasure.revisit.js";
import type { ErasureStepResult } from "./account-privacy.constants.js";

type ErasureStepTarget = { userId: string; closureRequestId: string };

export const ERASURE_STEP_RUNNERS: Record<
  AccountErasureStepName,
  (target: ErasureStepTarget) => Promise<ErasureStepResult | void>
> = {
  [AccountErasureStepName.PERSONAL_EXTRAS]: ({ userId }) => erasePersonalExtras(userId),
  [AccountErasureStepName.CONTENT_POSTS]: (target) => erasePosts(target),
  [AccountErasureStepName.CONTENT_COMMENTS]: ({ userId }) => eraseComments(userId),
  [AccountErasureStepName.CONTENT_REVIEWS]: ({ userId, closureRequestId }) =>
    eraseReviewImages(userId, closureRequestId),
  [AccountErasureStepName.CONTENT_BUILDS]: (target) => eraseBuildParticipation(target),
  [AccountErasureStepName.IDENTITY_RECORD]: (target) => anonymiseAccountIdentity(target),
  [AccountErasureStepName.FILE_DELETION]: ({ closureRequestId }) =>
    deleteQueuedFiles(closureRequestId),
  [AccountErasureStepName.EXTERNAL_DELETION]: (target) => requestExternalDeletions(target),
  [AccountErasureStepName.CACHE_REFRESH]: async () => {
    await revalidateWebCache([WEB_REVALIDATE_TAGS.peopleContent]);
  },
  [AccountErasureStepName.REVISIT_DEFERRED]: (target) => revisitDeferredContent(target),
  [AccountErasureStepName.FINALIZE]: (target) => finalizeErasure(target),
};
