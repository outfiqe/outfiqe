import type { LookCategory, LookDiscoveryStatus } from "@outfiqe/types";

export const LOOK_DISCOVERY_STATUS_VALUES = [
  "ELIGIBLE",
  "HELD_NEW_ACCOUNT",
  "HELD_REVIEW",
  "SUPPRESSED",
] satisfies LookDiscoveryStatus[];

export const LOOK_CATEGORY_VALUES = [
  "OUTFIT",
  "STYLING_IDEA",
  "PRODUCT_FIND",
  "REVIEW",
  "TREND_TALK",
] satisfies LookCategory[];

export const LOOK_DISCOVERY_STATUS_LABEL: Record<LookDiscoveryStatus, string> = {
  ELIGIBLE: "Shown in Explore",
  HELD_NEW_ACCOUNT: "Held: new account",
  HELD_REVIEW: "Held: under review",
  SUPPRESSED: "Hidden from Explore",
};

export const LOOK_DISCOVERY_STATUS_TONE: Record<
  LookDiscoveryStatus,
  "success" | "neutral" | "negative"
> = {
  ELIGIBLE: "success",
  HELD_NEW_ACCOUNT: "neutral",
  HELD_REVIEW: "neutral",
  SUPPRESSED: "negative",
};

export const LOOK_CATEGORY_LABEL: Record<LookCategory, string> = {
  OUTFIT: "Outfit",
  STYLING_IDEA: "Styling idea",
  PRODUCT_FIND: "Product find",
  REVIEW: "Review",
  TREND_TALK: "Trend talk",
};
