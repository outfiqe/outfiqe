import { addDays } from "date-fns/addDays";

import { env } from "#config/env.config.js";
import { museApplicationInviteTemplate } from "#email-templates/account.templates.js";
import { DomainEvents, eventBus } from "#events/event-bus.js";
import { UserRole } from "#generated/prisma/enums.js";
import { AccountStatus } from "#generated/prisma/enums.js";
import { buildCursorPage } from "#lib/pagination.utils.js";
import { isUniqueConstraintError } from "#lib/prisma.utils.js";
import logger from "#lib/winston.utils.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { platformAudit } from "#modules/platform-audit/platform-audit.service.js";
import { userRepository } from "#modules/users/user.repository.js";
import type { UserRecord } from "#modules/users/user.types.js";

import { MUSE_APPLICATION_WEB_PATH } from "./muse-application.constants.js";
import { emailApplicant, runAfterCommit } from "./muse-application.delivery.js";
import { museApplicationErrors, throwForApplyBlock } from "./muse-application.errors.js";
import { museApplicationRepository } from "./muse-application.repository.js";
import { emptyToNull, resolveApplyBlock } from "./muse-application.utils.js";
import {
  MUSE_INVITE_AUDIT_TARGET_TYPE,
  MUSE_INVITE_VALIDITY_DAYS,
} from "./muse-invite.constants.js";
import { museInviteRepository } from "./muse-invite.repository.js";
import type { CreateMuseInviteBody, ListMuseInvitesQuery } from "./muse-invite.schemas.js";
import type {
  MuseInvitePage,
  MuseInviteRecord,
  MuseInviteStatusCounts,
  MuseInviteView,
} from "./muse-invite.types.js";
import { toMuseInviteView } from "./muse-invite.utils.js";

const findInvitee = async (body: CreateMuseInviteBody): Promise<UserRecord> => {
  const invitee = body.userId
    ? await userRepository.findById(body.userId)
    : body.handle
      ? await userRepository.findByHandle(body.handle)
      : null;
  if (!invitee) throw museApplicationErrors.userNotFound();
  return invitee;
};

const assertCanBeInvited = async (invitee: UserRecord, now: Date): Promise<void> => {
  if (invitee.role !== UserRole.CUSTOMER || invitee.accountStatus !== AccountStatus.ACTIVE) {
    throw museApplicationErrors.inviteTargetInvalid();
  }
  const latestApplication = await museApplicationRepository.findLatestForUser(invitee.id);
  const blockReason = resolveApplyBlock(invitee, latestApplication, now);
  if (blockReason) throwForApplyBlock(blockReason, latestApplication?.reapplyAllowedAt ?? null);
};

const notifyInvitee = async (invite: MuseInviteRecord, inviteeEmail: string): Promise<void> => {
  await runAfterCommit("invite event", () =>
    eventBus.publish(DomainEvents.MUSE_APPLICATION_INVITED, {
      userId: invite.user.id,
      inviteId: invite.id,
    }),
  );
  const applicationUrl = `${env.FRONTEND_URL}${MUSE_APPLICATION_WEB_PATH}`;
  const { subject, html } = museApplicationInviteTemplate({ applicationUrl, note: invite.note });
  await runAfterCommit("invite email", () =>
    emailApplicant(invite.id, {
      to: inviteeEmail,
      subject,
      body: `You're invited to apply as an Outfiqe muse. Start your application: ${applicationUrl}`,
      html,
    }),
  );
};

export const museInviteService = {
  async create(staffId: string, body: CreateMuseInviteBody): Promise<MuseInviteView> {
    const now = new Date();
    const invitee = await findInvitee(body);
    await assertCanBeInvited(invitee, now);

    const invite = await museInviteRepository
      .create({
        userId: invitee.id,
        invitedById: staffId,
        note: emptyToNull(body.note),
        now,
        expiresAt: addDays(now, MUSE_INVITE_VALIDITY_DAYS),
      })
      .catch((error: unknown) => {
        if (isUniqueConstraintError(error)) throw museApplicationErrors.inviteAlreadyActive();
        throw error;
      });
    logger.info(`Muse invite created: ${invite.id} for ${invitee.id} by staff ${staffId}`);

    await platformAudit.record({
      actorUserId: staffId,
      action: PLATFORM_AUDIT_ACTION.MUSE_INVITE_CREATED,
      summary: `Invited @${invitee.handle} to apply as a muse`,
      targetType: MUSE_INVITE_AUDIT_TARGET_TYPE,
      targetId: invite.id,
      metadata: { inviteeId: invitee.id, expiresAt: invite.expiresAt.toISOString() },
    });
    await notifyInvitee(invite, invitee.email);
    return toMuseInviteView(invite, now);
  },

  async revoke(staffId: string, inviteId: string): Promise<MuseInviteView> {
    const now = new Date();
    const invite = await museInviteRepository.findById(inviteId);
    if (!invite) throw museApplicationErrors.inviteNotFound();
    if (!(await museInviteRepository.revoke(inviteId, now))) {
      throw museApplicationErrors.inviteNotActive();
    }
    logger.info(`Muse invite revoked: ${inviteId} by staff ${staffId}`);

    await platformAudit.record({
      actorUserId: staffId,
      action: PLATFORM_AUDIT_ACTION.MUSE_INVITE_REVOKED,
      summary: `Withdrew the muse invitation for @${invite.user.handle}`,
      targetType: MUSE_INVITE_AUDIT_TARGET_TYPE,
      targetId: inviteId,
      metadata: { inviteeId: invite.user.id },
    });
    return toMuseInviteView({ ...invite, revokedAt: now }, now);
  },

  async list(query: ListMuseInvitesQuery): Promise<MuseInvitePage> {
    const now = new Date();
    const rows = await museInviteRepository.list(query, now);
    const { items, nextCursor } = buildCursorPage(rows, query.limit, (row) => row.id);
    return { invites: items.map((invite) => toMuseInviteView(invite, now)), nextCursor };
  },

  async countByStatus(searchText?: string): Promise<MuseInviteStatusCounts> {
    return museInviteRepository.countByStatus(searchText, new Date());
  },
};
