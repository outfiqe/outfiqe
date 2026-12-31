import { z } from "zod";

export const MUSE_INVITE_STATUSES = ["ACTIVE", "USED", "REVOKED", "EXPIRED"] as const;

export const museInviteStatusSchema = z.enum(MUSE_INVITE_STATUSES);
export type MuseInviteStatusValue = z.infer<typeof museInviteStatusSchema>;

export const museInviteSchema = z.object({
  id: z.string(),
  status: museInviteStatusSchema,
  note: z.string().nullable(),
  createdAt: z.string(),
  expiresAt: z.string(),
  usedAt: z.string().nullable(),
  revokedAt: z.string().nullable(),
  invitee: z.object({
    id: z.string(),
    name: z.string(),
    handle: z.string(),
    avatarUrl: z.string().nullable(),
  }),
  invitedBy: z.object({ id: z.string(), name: z.string() }),
});
export type MuseInvite = z.infer<typeof museInviteSchema>;

export const museInviteStatusCountsSchema = z.record(museInviteStatusSchema, z.number());
export type MuseInviteStatusCounts = z.infer<typeof museInviteStatusCountsSchema>;

export const museInvitePageSchema = z.object({
  invites: z.array(museInviteSchema),
  nextCursor: z.string().nullable(),
});
export type MuseInvitePage = z.infer<typeof museInvitePageSchema>;
