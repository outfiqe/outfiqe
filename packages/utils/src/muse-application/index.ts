export const MUSE_TERMS_VERSION = "2026-12-04";

export const MUSE_APPLICANT_NOTE_MAX_LENGTH = 600;

export const MUSE_REAPPLY_COOLDOWN_DAYS = 30;
export const MUSE_REOPEN_WINDOW_DAYS = 14;
export const MUSE_APPLICATION_PHOTO_RETENTION_DAYS = 90;

export const MUSE_REVIEW_MESSAGE_MIN_LENGTH = 10;
export const MUSE_REVIEW_MESSAGE_MAX_LENGTH = 500;
export const MUSE_INTERNAL_NOTE_MIN_LENGTH = 1;
export const MUSE_INTERNAL_NOTE_MAX_LENGTH = 2000;

export const MUSE_STYLE_INTERESTS = [
  { value: "streetwear", label: "Streetwear" },
  { value: "ethnic-traditional", label: "Ethnic and traditional" },
  { value: "minimal", label: "Minimal" },
  { value: "thrift-vintage", label: "Thrift and vintage" },
  { value: "formal", label: "Formal" },
  { value: "sporty", label: "Sporty" },
  { value: "boho", label: "Boho" },
  { value: "party", label: "Party" },
] as const;

export type MuseStyleInterest = (typeof MUSE_STYLE_INTERESTS)[number]["value"];

export const MUSE_SOCIAL_PLATFORM = {
  INSTAGRAM: "INSTAGRAM",
  FACEBOOK: "FACEBOOK",
  YOUTUBE: "YOUTUBE",
  TIKTOK: "TIKTOK",
  OTHER: "OTHER",
} as const;

export type MuseSocialPlatformValue =
  (typeof MUSE_SOCIAL_PLATFORM)[keyof typeof MUSE_SOCIAL_PLATFORM];

export const MUSE_SOCIAL_PLATFORM_LABELS: Record<MuseSocialPlatformValue, string> = {
  INSTAGRAM: "Instagram",
  FACEBOOK: "Facebook",
  YOUTUBE: "YouTube",
  TIKTOK: "TikTok",
  OTHER: "Other",
};
