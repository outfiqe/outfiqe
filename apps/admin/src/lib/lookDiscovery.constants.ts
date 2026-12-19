import type { LookDiscoveryStatus } from "@outfiqe/types";

export const LOOK_DISCOVERY_STATUS_VALUES = [
  "ELIGIBLE",
  "HELD_NEW_ACCOUNT",
  "HELD_REVIEW",
  "SUPPRESSED",
] satisfies LookDiscoveryStatus[];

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
