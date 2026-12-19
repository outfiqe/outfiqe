import type { Prisma } from "#generated/prisma/client.js";

export const MUSE_INVITE_VALIDITY_DAYS = 30;
export const MUSE_INVITE_NOTE_MAX_LENGTH = 500;
export const MUSE_INVITE_AUDIT_TARGET_TYPE = "muse-application-invite";

export const MUSE_INVITE_STATUS = {
  ACTIVE: "ACTIVE",
  USED: "USED",
  REVOKED: "REVOKED",
  EXPIRED: "EXPIRED",
} as const;

const MUSE_INVITE_PERSON_SELECT = {
  id: true,
  name: true,
  handle: true,
  avatarUrl: true,
} as const satisfies Prisma.UserSelect;

export const MUSE_INVITE_SELECT = {
  id: true,
  note: true,
  createdAt: true,
  expiresAt: true,
  usedAt: true,
  revokedAt: true,
  user: { select: MUSE_INVITE_PERSON_SELECT },
  invitedBy: { select: { id: true, name: true } },
} as const satisfies Prisma.MuseApplicationInviteSelect;
