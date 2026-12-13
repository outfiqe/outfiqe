import { LegalHoldTarget } from "#generated/prisma/enums.js";

export const LEGAL_HOLD_NOTE_MAX_LENGTH = 2_000;

export const DEFAULT_LEGAL_HOLD_PAGE_SIZE = 20;
export const MAX_LEGAL_HOLD_PAGE_SIZE = 50;

export const LEGAL_HOLD_AUDIT_TARGET_TYPE = "legal-hold";

export const LEGAL_HOLD_TARGET_TABLES: Record<LegalHoldTarget, string> = {
  [LegalHoldTarget.CREATOR_LOOK]: "creator_looks",
  [LegalHoldTarget.OUTFIT_BUILD]: "outfits",
  [LegalHoldTarget.OUTFIT_PHOTO]: "outfit_photos",
  [LegalHoldTarget.USER]: "users",
};
