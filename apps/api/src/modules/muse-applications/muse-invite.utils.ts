import { MUSE_INVITE_STATUS } from "./muse-invite.constants.js";
import type { MuseInviteRecord, MuseInviteStatus, MuseInviteView } from "./muse-invite.types.js";

export const resolveMuseInviteStatus = (
  { usedAt, revokedAt, expiresAt }: Pick<MuseInviteRecord, "usedAt" | "revokedAt" | "expiresAt">,
  now: Date,
): MuseInviteStatus => {
  if (usedAt) return MUSE_INVITE_STATUS.USED;
  if (revokedAt) return MUSE_INVITE_STATUS.REVOKED;
  return expiresAt > now ? MUSE_INVITE_STATUS.ACTIVE : MUSE_INVITE_STATUS.EXPIRED;
};

export const toMuseInviteView = (invite: MuseInviteRecord, now: Date): MuseInviteView => ({
  id: invite.id,
  status: resolveMuseInviteStatus(invite, now),
  note: invite.note,
  createdAt: invite.createdAt,
  expiresAt: invite.expiresAt,
  usedAt: invite.usedAt,
  revokedAt: invite.revokedAt,
  invitee: invite.user,
  invitedBy: invite.invitedBy,
});
