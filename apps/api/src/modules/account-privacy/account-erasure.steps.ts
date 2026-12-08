import { WEB_REVALIDATE_TAGS } from "@outfiqe/utils";

import { AccountErasureStepName } from "#generated/prisma/enums.js";
import { revalidateWebCache } from "#lib/web-cache.utils.js";

import { deleteQueuedFiles } from "./account-erasure.files.js";
import { erasePersonalExtras } from "./account-erasure.personal-extras.js";

type ErasureStepTarget = { userId: string; closureRequestId: string };

export const ERASURE_STEP_RUNNERS: Record<
  AccountErasureStepName,
  (target: ErasureStepTarget) => Promise<void>
> = {
  [AccountErasureStepName.PERSONAL_EXTRAS]: ({ userId }) => erasePersonalExtras(userId),
  [AccountErasureStepName.FILE_DELETION]: ({ closureRequestId }) =>
    deleteQueuedFiles(closureRequestId),
  [AccountErasureStepName.CACHE_REFRESH]: async () => {
    await revalidateWebCache([WEB_REVALIDATE_TAGS.peopleContent]);
  },
};
