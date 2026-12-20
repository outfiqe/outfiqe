import { millisecondsInHour } from "date-fns/constants";

export const BRAND_PROFILE_ACTIVITY_FIELDS = [
  "contactName",
  "phone",
  "instagram",
  "avatarUrl",
  "bannerUrl",
  "tagReviewPolicy",
  "autoApproveVerifiedBuyers",
  "memberTagAccess",
] as const;

export const BRAND_WORKSPACE_CREATE_RATE_LIMIT_WINDOW_MS = millisecondsInHour;
export const BRAND_WORKSPACE_CREATE_RATE_LIMIT_MAX_REQUESTS = 10;
