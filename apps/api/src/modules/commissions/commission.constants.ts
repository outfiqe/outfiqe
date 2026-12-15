import { millisecondsInHour } from "date-fns/constants";
export const COMMISSION_SWEEP_INTERVAL_MS = millisecondsInHour;

export const COMMISSION_RECIPIENT_KIND = {
  PERSON: "PERSON",
  BRAND: "BRAND",
} as const;

export const CREATOR_ACCOUNT_CLOSED_VOID_REASON = "Creator account was closed before the order.";

export const CREATOR_ACCOUNT_CLOSED_LATE_VOID_REASON =
  "Creator account was closed before this commission settled.";

export const COMMISSION_TIER_AUDIT_TARGET_TYPE = "CommissionTier";

export const COMMISSION_AUDIT_TARGET_TYPE = "CreatorCommission";

export const CLOSURE_REVIEW_HOLD_REASON =
  "Held while the earner's account closure request is reviewed.";

export const CLOSURE_REQUEST_VOID_REASON =
  "Earner's account was closed while this commission was held for the closure review.";
