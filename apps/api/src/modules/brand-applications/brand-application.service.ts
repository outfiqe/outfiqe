import { millisecondsInDay } from "date-fns/constants";

import { env } from "#config/env.config.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import {
  brandApplicationReceivedInternalTemplate,
  brandApprovedTemplate,
  brandRejectedTemplate,
} from "#email-templates/brand.templates.js";
import { DomainEvents, eventBus } from "#events/event-bus.js";
import { BrandApplicationStatus } from "#generated/prisma/enums.js";
import { sendEmail } from "#lib/email.utils.js";
import { generateOpaqueToken, hashToken } from "#lib/opaque-token.utils.js";
import { buildCursorPage } from "#lib/pagination.utils.js";
import logger from "#lib/winston.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { sellingHoldService } from "#modules/brand-compliance/selling-hold.service.js";
import { locationService } from "#modules/locations/location.service.js";
import { policyAcceptanceService } from "#modules/policies/acceptance.service.js";
import { userRepository } from "#modules/users/user.repository.js";

import { brandApplicationErrors } from "./brand-application.errors.js";
import { brandApplicationRepository } from "./brand-application.repository.js";
import type { ListBrandApplicationsQuery } from "./brand-application.schemas.js";
import type {
  BrandApplicationPage,
  BrandApplicationRecord,
  BrandInviteDeliveryResult,
  SubmitBrandApplicationInput,
} from "./brand-application.types.js";

const INVITE_TTL_MS = 7 * millisecondsInDay;

const requirePendingApplication = async (
  applicationId: string,
): Promise<BrandApplicationRecord> => {
  const application = await brandApplicationRepository.findById(applicationId);
  if (!application) {
    throw new AppError("NOT_FOUND", "Brand application not found.", HTTP_STATUS.NOT_FOUND);
  }

  if (application.status !== BrandApplicationStatus.PENDING) {
    throw brandApplicationErrors.alreadyReviewed();
  }

  return application;
};

const emailBrandInvite = async (
  { brandName, email }: BrandApplicationRecord,
  inviteToken: string,
): Promise<boolean> => {
  const inviteUrl = `${env.FRONTEND_URL}/register/brand?token=${inviteToken}`;
  const { subject, html } = brandApprovedTemplate(brandName, inviteUrl);

  return sendEmail({
    to: email,
    subject,
    body: `${brandName} is approved. Set up your account: ${inviteUrl}`,
    html,
  });
};

export const brandApplicationService = {
  async submit({
    acceptedPolicyVersionIds: offeredVersionIds,
    ...input
  }: SubmitBrandApplicationInput): Promise<BrandApplicationRecord> {
    const acceptedPolicyVersionIds =
      await policyAcceptanceService.assertUserAgreementsAccepted(offeredVersionIds);
    const location = input.locationId
      ? await locationService.findSelectableLocation(input.locationId)
      : null;
    const application = await brandApplicationRepository.create({
      ...input,
      locationId: location?.locationId ?? null,
      city: location?.label ?? null,
      acceptedPolicyVersionIds,
      acceptedPoliciesAt: acceptedPolicyVersionIds.length > 0 ? new Date() : null,
    });

    const { subject, html } = brandApplicationReceivedInternalTemplate({
      ...input,
      reviewUrl: `${env.ADMIN_URL}/brand-applications`,
    });

    await sendEmail({
      to: env.OPS_NOTIFICATION_EMAIL,
      subject,
      body: `${input.brandName} applied. Review it in the admin panel: ${env.ADMIN_URL}/brand-applications`,
      html,
    });

    await eventBus.publish(DomainEvents.BRAND_APPLICATION_SUBMITTED, {
      applicationId: application.id,
      brandName: application.brandName,
    });

    logger.info(`Brand application received: ${application.id}`);
    return application;
  },

  async list(query: ListBrandApplicationsQuery): Promise<BrandApplicationPage> {
    const rows = await brandApplicationRepository.list(query.status, {
      cursor: query.cursor,
      limit: query.limit,
    });

    const { items: applications, nextCursor } = buildCursorPage(rows, query.limit, (row) => row.id);
    return { applications, nextCursor };
  },

  async approve(
    applicationId: string,
    adminUserId: string,
  ): Promise<BrandInviteDeliveryResult & { brandName: string }> {
    const application = await requirePendingApplication(applicationId);
    const { email } = application;

    const existingAccountWithEmail = await userRepository.findByEmail(email);
    if (existingAccountWithEmail) {
      throw new AppError(
        "EMAIL_ALREADY_REGISTERED",
        "This email already belongs to an Outfiqe account, so brand setup can't be completed. Reject this application and ask the applicant to reapply with an email that isn't registered.",
        HTTP_STATUS.CONFLICT,
      );
    }

    const inviteToken = generateOpaqueToken();
    const { brandId } = await brandApplicationRepository.approve(application, {
      reviewedById: adminUserId,
      tokenHash: hashToken(inviteToken),
      expiresAt: new Date(Date.now() + INVITE_TTL_MS),
    });
    await sellingHoldService.refresh(brandId);

    const isInviteDelivered = await emailBrandInvite(application, inviteToken);

    logger.info(`Brand application approved: ${applicationId} by admin ${adminUserId}`);
    return { isInviteDelivered, brandName: application.brandName };
  },

  async resendInvite(
    applicationId: string,
    adminUserId: string,
  ): Promise<BrandInviteDeliveryResult> {
    const application = await brandApplicationRepository.findById(applicationId);
    if (!application) {
      throw new AppError("NOT_FOUND", "Brand application not found.", HTTP_STATUS.NOT_FOUND);
    }

    const inviteToken = generateOpaqueToken();
    const isInviteRotated = await brandApplicationRepository.rotateUnacceptedInvite(applicationId, {
      tokenHash: hashToken(inviteToken),
      expiresAt: new Date(Date.now() + INVITE_TTL_MS),
    });
    if (!isInviteRotated) {
      throw new AppError(
        "NO_INVITE_TO_RESEND",
        "This brand has no invite waiting. It may already have set up its account.",
        HTTP_STATUS.CONFLICT,
      );
    }

    const isInviteDelivered = await emailBrandInvite(application, inviteToken);

    logger.info(`Brand invite resent: ${applicationId} by admin ${adminUserId}`);
    return { isInviteDelivered };
  },

  async reject(
    applicationId: string,
    adminUserId: string,
    reason?: string,
  ): Promise<{ brandName: string }> {
    const application = await requirePendingApplication(applicationId);

    await brandApplicationRepository.reject(applicationId, adminUserId);

    const { brandName, email } = application;

    const { subject, html } = brandRejectedTemplate(brandName, reason);
    await sendEmail({
      to: email,
      subject,
      body: `An update on your Outfiqe application for ${brandName}.`,
      html,
    });

    logger.info(`Brand application rejected: ${applicationId} by admin ${adminUserId}`);
    return { brandName };
  },
};
