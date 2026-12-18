import { millisecondsInDay } from "date-fns/constants";

import { env } from "#config/env.config.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { adminInviteTemplate } from "#email-templates/account.templates.js";
import { sendEmail } from "#lib/email.utils.js";
import { maskEmailAddress } from "#lib/email-mask.utils.js";
import { generateOpaqueToken, hashToken } from "#lib/opaque-token.utils.js";
import logger from "#lib/winston.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { crmAccessRepository } from "#modules/crm-access/crm-access.repository.js";
import { platformAccessService } from "#modules/platform-access/platform-access.service.js";
import { userRepository } from "#modules/users/user.repository.js";

import { adminInviteRepository } from "./admin-invite.repository.js";
import type { AdminInviteListResult } from "./admin-invite.types.js";
import { toSummary } from "./admin-invite.utils.js";

const INVITE_TTL_MS = 7 * millisecondsInDay;

export const adminInviteService = {
  async invite(email: string, name: string, roleId: string, invitedById: string): Promise<void> {
    const existingUser = await userRepository.findByEmail(email);
    if (existingUser) {
      throw new AppError(
        "USER_EXISTS",
        "An account with this email already exists.",
        HTTP_STATUS.CONFLICT,
      );
    }

    const pendingInvite = await adminInviteRepository.findPendingByEmail(email);
    if (pendingInvite) {
      throw new AppError(
        "INVITE_ALREADY_PENDING",
        "An invite is already pending for this email.",
        HTTP_STATUS.CONFLICT,
      );
    }

    const platformOrganization = await crmAccessRepository.findPlatformOrganization();
    const role =
      platformOrganization &&
      (await crmAccessRepository.findRoleById(platformOrganization.id, roleId));
    if (!role) {
      throw new AppError("ROLE_NOT_FOUND", "That role could not be found.", HTTP_STATUS.NOT_FOUND);
    }

    const rawToken = generateOpaqueToken();
    await adminInviteRepository.create({
      email,
      name,
      roleId,
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + INVITE_TTL_MS),
      invitedById,
    });

    const inviteUrl = `${env.ADMIN_URL}/register?token=${rawToken}`;
    const { subject, html } = adminInviteTemplate(name, inviteUrl);

    await sendEmail({
      to: email,
      subject,
      body: `You've been invited to administer Outfiqe: ${inviteUrl}`,
      html,
    });

    logger.info(`Admin invite sent to ${maskEmailAddress(email)} by ${invitedById}`);
  },

  async list(viewerUserId: string): Promise<AdminInviteListResult> {
    const invites = await adminInviteRepository.list();
    const coFounderEmails = await adminInviteRepository.findPlatformCoFounderEmails(
      invites.map((invite) => invite.email),
    );
    const viewerPermissionKeys = await platformAccessService.permissionKeysFor(viewerUserId);

    return {
      invites: invites.map((invite) => toSummary(invite, coFounderEmails.has(invite.email))),
      viewerPermissionKeys,
    };
  },
};
