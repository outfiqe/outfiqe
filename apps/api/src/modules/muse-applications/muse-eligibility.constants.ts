import { millisecondsInMinute } from "date-fns/constants";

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
