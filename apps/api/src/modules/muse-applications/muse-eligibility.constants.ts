import { millisecondsInDay, millisecondsInMinute, secondsInDay } from "date-fns/constants";

export const MUSE_ELIGIBILITY_SETTING_KEY = {
  minFollowers: "muse.eligibility.minFollowers",
  minQualifiedViews: "muse.eligibility.minQualifiedViews",
  qualifiedViewsWindowDays: "muse.eligibility.qualifiedViewsWindowDays",
  minAccountAgeDays: "muse.eligibility.minAccountAgeDays",
  minActiveWeeks: "muse.eligibility.minActiveWeeks",
  activeWeeksWindow: "muse.eligibility.activeWeeksWindow",
  cleanRecordDays: "muse.eligibility.cleanRecordDays",
} as const;

export const MUSE_ELIGIBILITY_CACHE_NAMESPACE = "muse-eligibility";

export const MUSE_ELIGIBILITY_READ_RATE_LIMIT_NAMESPACE = "muse-eligibility-read";
export const MUSE_ELIGIBILITY_READ_WINDOW_MS = millisecondsInMinute;
export const MUSE_ELIGIBILITY_READ_MAX_PER_WINDOW = 30;

export const DAYS_PER_WEEK = 7;

export const MUSE_ELIGIBILITY_NOTICE_INTERVAL_MS = millisecondsInDay;
export const MUSE_ELIGIBILITY_NOTICE_BATCH_SIZE = 100;
export const MUSE_ELIGIBILITY_NOTICE_MAX_BATCHES_PER_RUN = 10;
export const MUSE_ELIGIBILITY_NOTICE_CURSOR_NAMESPACE = "muse-eligibility-notice";
export const MUSE_ELIGIBILITY_NOTICE_CURSOR_ID = "cursor";
export const MUSE_ELIGIBILITY_NOTICE_CURSOR_TTL_SECONDS = secondsInDay * 2;
