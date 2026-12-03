import { millisecondsInDay } from "date-fns/constants";

import { MuseApplicationStatus } from "#generated/prisma/enums.js";

export const ACTIVE_MUSE_APPLICATION_STATUSES: readonly MuseApplicationStatus[] = [
  MuseApplicationStatus.PENDING_REVIEW,
  MuseApplicationStatus.UNDER_REVIEW,
  MuseApplicationStatus.MORE_INFO_REQUIRED,
];

export const MUSE_APPLICATION_SUBMIT_WINDOW_MS = millisecondsInDay;
export const MUSE_APPLICATION_SUBMIT_MAX_PER_WINDOW = 5;
export const MUSE_APPLICATION_SUBMIT_RATE_LIMIT_NAMESPACE = "muse-application-submit";

export const MUSE_APPLY_BLOCK_REASON = {
  STAFF_OR_BRAND_ACCOUNT: "STAFF_OR_BRAND_ACCOUNT",
  ALREADY_A_MUSE: "ALREADY_A_MUSE",
  ACTIVE_APPLICATION: "ACTIVE_APPLICATION",
  REAPPLY_COOLDOWN: "REAPPLY_COOLDOWN",
} as const;

export const PHOTO_SORT_ORDER_START = 0;
