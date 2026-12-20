import type { MuseInviteStatusValue } from "../api/museInvitesSchemas";

export const MUSE_INVITE_STATUS_LABEL: Record<MuseInviteStatusValue, string> = {
  ACTIVE: "Active",
  USED: "Used",
  REVOKED: "Revoked",
  EXPIRED: "Expired",
};

export const MUSE_INVITE_STATUS_TONE: Record<
  MuseInviteStatusValue,
  "neutral" | "positive" | "success" | "negative"
> = {
  ACTIVE: "positive",
  USED: "success",
  REVOKED: "negative",
  EXPIRED: "neutral",
};

export const MUSE_INVITE_STATUS_QUERY_KEY = "status";
export const DEFAULT_INVITE_STATUS: MuseInviteStatusValue = "ACTIVE";

export const MUSE_INVITE_EMPTY_MESSAGE: Record<MuseInviteStatusValue, string> = {
  ACTIVE: "No open invitations. Invite a member to apply.",
  USED: "No invitation has been used yet.",
  REVOKED: "No invitations have been revoked.",
  EXPIRED: "No invitations have expired.",
};

export const MUSE_INVITE_NOTE_MAX_LENGTH = 500;

export const MUSE_INVITE_ERROR_CODE = {
  USER_NOT_FOUND: "USER_NOT_FOUND",
  INVITE_TARGET_INVALID: "INVITE_TARGET_INVALID",
  ALREADY_A_MUSE: "ALREADY_A_MUSE",
  ACTIVE_APPLICATION_EXISTS: "ACTIVE_APPLICATION_EXISTS",
  REAPPLY_COOLDOWN: "REAPPLY_COOLDOWN",
  INVITE_ALREADY_ACTIVE: "INVITE_ALREADY_ACTIVE",
  INVITE_NOT_FOUND: "INVITE_NOT_FOUND",
  INVITE_NOT_ACTIVE: "INVITE_NOT_ACTIVE",
} as const;

export const MUSE_INVITE_ERROR_MESSAGE: Record<string, string> = {
  [MUSE_INVITE_ERROR_CODE.USER_NOT_FOUND]: "No member has that handle. Check the spelling.",
  [MUSE_INVITE_ERROR_CODE.INVITE_TARGET_INVALID]:
    "Only active shopper accounts can be invited. Brands, staff and suspended accounts cannot.",
  [MUSE_INVITE_ERROR_CODE.ALREADY_A_MUSE]: "This member is already a muse.",
  [MUSE_INVITE_ERROR_CODE.ACTIVE_APPLICATION_EXISTS]:
    "This member already has a muse application in review.",
  [MUSE_INVITE_ERROR_CODE.REAPPLY_COOLDOWN]:
    "This member applied recently and has to wait before applying again.",
  [MUSE_INVITE_ERROR_CODE.INVITE_ALREADY_ACTIVE]: "This member already has an open invitation.",
  [MUSE_INVITE_ERROR_CODE.INVITE_NOT_FOUND]: "That invitation no longer exists.",
  [MUSE_INVITE_ERROR_CODE.INVITE_NOT_ACTIVE]: "That invitation was already used or withdrawn.",
};

export const MISSING_HANDLE_MESSAGE = "Enter the member's handle.";
