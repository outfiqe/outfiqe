import type { Prisma } from "#generated/prisma/client.js";

import type { MUSE_INVITE_SELECT, MUSE_INVITE_STATUS } from "./muse-invite.constants.js";

export type MuseInviteStatus = (typeof MUSE_INVITE_STATUS)[keyof typeof MUSE_INVITE_STATUS];

export type MuseInviteStatusCounts = Record<MuseInviteStatus, number>;

export type MuseInviteRecord = Prisma.MuseApplicationInviteGetPayload<{
  select: typeof MUSE_INVITE_SELECT;
}>;

export type MuseInviteView = {
  id: string;
  status: MuseInviteStatus;
  note: string | null;
  createdAt: Date;
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
  invitee: MuseInviteRecord["user"];
  invitedBy: MuseInviteRecord["invitedBy"];
};

export type MuseInvitePage = {
  invites: MuseInviteView[];
  nextCursor: string | null;
};

export type CreateMuseInviteInput = {
  userId: string;
  invitedById: string;
  note: string | null;
  now: Date;
  expiresAt: Date;
};
