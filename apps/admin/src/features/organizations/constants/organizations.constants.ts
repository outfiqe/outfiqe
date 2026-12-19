import { OWNER_HANDOFF_STATUS, type OwnerHandoffStatus } from "@outfiqe/utils";

export const ORGANIZATIONS_QUERY_KEY = ["organizations"];

export const BRAND_HAS_NO_OWNER_ERROR_CODE = "BRAND_HAS_NO_OWNER";

export const OWNER_HANDOFF_BADGE_TONE = {
  [OWNER_HANDOFF_STATUS.AWAITING_OWNER]: "neutral",
  [OWNER_HANDOFF_STATUS.HANDOFF_EXPIRED]: "negative",
  [OWNER_HANDOFF_STATUS.NO_OWNER_INVITED]: "negative",
} as const satisfies Record<OwnerHandoffStatus, "neutral" | "negative">;

export const OWNER_HANDOFF_ACTION_LABEL = {
  [OWNER_HANDOFF_STATUS.AWAITING_OWNER]: "Resend",
  [OWNER_HANDOFF_STATUS.HANDOFF_EXPIRED]: "Send to owner",
  [OWNER_HANDOFF_STATUS.NO_OWNER_INVITED]: "Send to owner",
} as const satisfies Record<OwnerHandoffStatus, string>;
