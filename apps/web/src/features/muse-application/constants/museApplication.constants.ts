export const MUSE_APPLICATION_STATUS = {
  PENDING_REVIEW: "PENDING_REVIEW",
  UNDER_REVIEW: "UNDER_REVIEW",
  MORE_INFO_REQUIRED: "MORE_INFO_REQUIRED",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  WITHDRAWN: "WITHDRAWN",
} as const;

export type MuseApplicationStatusValue =
  (typeof MUSE_APPLICATION_STATUS)[keyof typeof MUSE_APPLICATION_STATUS];

export const MUSE_APPLICATION_METHOD = {
  ON_PLATFORM: "ON_PLATFORM",
  SOCIAL_PROFILE: "SOCIAL_PROFILE",
  OUTFIT_PHOTOS: "OUTFIT_PHOTOS",
} as const;

export type MuseApplicationMethodValue =
  (typeof MUSE_APPLICATION_METHOD)[keyof typeof MUSE_APPLICATION_METHOD];

export const MUSE_APPLY_BLOCK_REASON = {
  STAFF_OR_BRAND_ACCOUNT: "STAFF_OR_BRAND_ACCOUNT",
  ALREADY_A_MUSE: "ALREADY_A_MUSE",
  ACTIVE_APPLICATION: "ACTIVE_APPLICATION",
  REAPPLY_COOLDOWN: "REAPPLY_COOLDOWN",
} as const;

export const MUSE_APPLICATION_ERROR_CODE = {
  TERMS_OUTDATED: "TERMS_OUTDATED",
  ALREADY_A_MUSE: "ALREADY_A_MUSE",
  ACTIVE_APPLICATION_EXISTS: "ACTIVE_APPLICATION_EXISTS",
  REAPPLY_COOLDOWN: "REAPPLY_COOLDOWN",
  SOCIAL_PROFILE_ALREADY_SUBMITTED: "SOCIAL_PROFILE_ALREADY_SUBMITTED",
  INVALID_SOCIAL_PROFILE: "INVALID_SOCIAL_PROFILE",
  PHOTO_UNUSABLE: "PHOTO_UNUSABLE",
  DUPLICATE_PHOTO: "DUPLICATE_PHOTO",
  STAFF_CANNOT_APPLY: "STAFF_CANNOT_APPLY",
  RATE_LIMITED: "RATE_LIMITED",
  MUSE_NOT_ELIGIBLE: "MUSE_NOT_ELIGIBLE",
  APPLICATION_NOT_EDITABLE: "APPLICATION_NOT_EDITABLE",
  APPLICATION_NOT_WITHDRAWABLE: "APPLICATION_NOT_WITHDRAWABLE",
} as const;

export const MUSE_APPLICATION_QUERY_SCOPE = ["muse-application"] as const;
export const MUSE_APPLICATION_QUERY_KEY = [...MUSE_APPLICATION_QUERY_SCOPE, "mine"] as const;
export const MUSE_ELIGIBILITY_QUERY_KEY = [...MUSE_APPLICATION_QUERY_SCOPE, "eligibility"] as const;

export const MUSE_APPLY_PATH = "/muse/apply";
export const MUSE_DASHBOARD_PATH = "/overview";
export const MUSE_TERMS_PATH = "/legal/creator-terms";

export const MUSE_APPLICATION_TIME_ZONE = "Asia/Kathmandu";
export const MUSE_APPLICATION_DATE_LOCALE = "en-GB";

export const ACCEPTED_PHOTO_MIME_TYPES: readonly string[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
];
export const PHOTO_FILE_INPUT_ACCEPT = ACCEPTED_PHOTO_MIME_TYPES.join(",");
export const MAX_PHOTO_SIZE_MB = 5;
export const BYTES_PER_MEGABYTE = 1024 * 1024;
export const MAX_PHOTO_SIZE_BYTES = MAX_PHOTO_SIZE_MB * BYTES_PER_MEGABYTE;

export const MUSE_DRAFT_STORAGE_KEY_PREFIX = "outfiqe:muse-application-draft:";
export const MUSE_DRAFT_VERSION = 1;
export const MUSE_DRAFT_AUTOSAVE_DELAY_MS = 800;

export const FORM_PHASE = {
  FILLING_IN: "FILLING_IN",
  REVIEWING: "REVIEWING",
} as const;

export type FormPhase = (typeof FORM_PHASE)[keyof typeof FORM_PHASE];

export const FORM_MODE = {
  CREATE: "CREATE",
  EDIT: "EDIT",
} as const;

export type FormMode = (typeof FORM_MODE)[keyof typeof FORM_MODE];

export const MUSE_APPLICATION_VIEW = {
  FORM: "FORM",
  EDIT_FORM: "EDIT_FORM",
  IN_REVIEW: "IN_REVIEW",
  APPROVED: "APPROVED",
  REJECTED_COOLDOWN: "REJECTED_COOLDOWN",
  STAFF_OR_BRAND: "STAFF_OR_BRAND",
  UNAVAILABLE: "UNAVAILABLE",
} as const;

export type MuseApplicationView =
  (typeof MUSE_APPLICATION_VIEW)[keyof typeof MUSE_APPLICATION_VIEW];

export const METHOD_OPTIONS: { value: MuseApplicationMethodValue; label: string }[] = [
  { value: MUSE_APPLICATION_METHOD.ON_PLATFORM, label: "Outfiqe profile" },
  { value: MUSE_APPLICATION_METHOD.SOCIAL_PROFILE, label: "Social profile" },
  { value: MUSE_APPLICATION_METHOD.OUTFIT_PHOTOS, label: "Outfit photos" },
];

export const APPLIED_WITH_LABEL: Record<MuseApplicationMethodValue, string> = {
  ON_PLATFORM: "your Outfiqe profile",
  SOCIAL_PROFILE: "your social profile",
  OUTFIT_PHOTOS: "outfit photos",
};

export const MUSE_APPLY_ACCESS = {
  ALREADY_A_MUSE: "ALREADY_A_MUSE",
  CLOSED: "CLOSED",
  ELIGIBLE: "ELIGIBLE",
  INVITED_ONLY: "INVITED_ONLY",
  ELIGIBLE_AND_INVITED: "ELIGIBLE_AND_INVITED",
} as const;

export type MuseApplyAccess = (typeof MUSE_APPLY_ACCESS)[keyof typeof MUSE_APPLY_ACCESS];

export const NUMBER_LOCALE = "en-US";

export const PHOTO_UPLOAD_STATUS = {
  UPLOADING: "UPLOADING",
  UPLOADED: "UPLOADED",
  FAILED: "FAILED",
} as const;

export type PhotoUploadStatus = (typeof PHOTO_UPLOAD_STATUS)[keyof typeof PHOTO_UPLOAD_STATUS];

export const STYLE_INTERESTS_LABEL_ID = "muse-style-interests-label";

export const MUSE_TERMS_SUMMARY_POINTS = [
  "Muse content is about fashion: outfits, clothing, styling and the products you wear. Unrelated or promotional posts don't count as muse content.",
  "Your content must be authentic and your own. Don't misrepresent products, brands or outfits, or post someone else's photos without permission.",
  "Muse status isn't a one-time approval. Repeatedly breaking the content rules can lead to a warning, a suspension or losing muse status.",
  "You keep ownership of your content. Outfiqe shows it inside the app, and only uses it in outside marketing if you opt in.",
  "You earn commission on qualifying sales made through your tags and links. Buying through your own tag or link never earns commission.",
  "Faking taps, clicks, sales, reviews or rankings, or hiding that you were paid or gifted a product, is not allowed.",
];
