import { addDays } from "date-fns/addDays";
import { format } from "date-fns/format";

import { env } from "#config/env.config.js";
import {
  crmTrialGrantedTemplate,
  crmTrialStaffPausedTemplate,
} from "#email-templates/crm.templates.js";
import { DomainEvents, eventBus } from "#events/event-bus.js";
import { sendEmail } from "#lib/email.utils.js";
import logger from "#lib/winston.utils.js";
import type { AppError } from "#middlewares/error-handler.js";
import { brandRepository } from "#modules/brands/brand.repository.js";
import { userRepository } from "#modules/users/user.repository.js";
import { describeError } from "#redis/redis.utils.js";

import type {
  OrganizationListItem,
  OrganizationRecord,
  TrimmedWorkspaceSeats,
} from "../crm-access.types.js";
import { buildOrganizationAdminUrl } from "../crm-access.utils.js";
import { crmOrganizationRepository } from "./organization.repository.js";
import { crmOrganizationTrialErrors } from "./organization-trial.errors.js";
import { crmOrganizationTrialRepository } from "./organization-trial.repository.js";

const CRM_HOME_PATH = "/crm";
const CRM_BILLING_PATH = "/crm/billing";
const TRIAL_END_DATE_FORMAT = "d MMMM yyyy";

type TrialOutcome = {
  organization: OrganizationListItem;
};

type EndedTrialOutcome = TrialOutcome & {
  previousTrialEndsAt: Date | null;
  trimmedSeats: TrimmedWorkspaceSeats | null;
};

const findBrandOwnerEmail = async (linkedBrandId: string | null): Promise<string | null> => {
  if (!linkedBrandId) return null;

  const ownerUserId = await brandRepository.findOwnerUserId(linkedBrandId);
  const owner = ownerUserId ? await userRepository.findById(ownerUserId) : null;
  return owner?.email ?? null;
};

const emailBrandOwner = async (
  organization: OrganizationRecord,
  buildMessage: (organization: OrganizationRecord) => {
    subject: string;
    html: string;
    body: string;
  },
): Promise<void> => {
  try {
    const ownerEmail = await findBrandOwnerEmail(organization.linkedBrandId);
    if (!ownerEmail) return;

    await sendEmail({ to: ownerEmail, ...buildMessage(organization) });
  } catch (error) {
    logger.error(
      `Free trial email for organization ${organization.id} failed: ${describeError(error)}`,
    );
  }
};

const buildAdminUrl = (organization: OrganizationRecord, path: string): string =>
  buildOrganizationAdminUrl(organization, path, env.ADMIN_URL, env.TENANT_BASE_DOMAIN);

const emailTrialGranted = async (
  organization: OrganizationRecord,
  { trialDays, endsAt, staffSeats }: { trialDays: number; endsAt: Date; staffSeats: number },
): Promise<void> =>
  emailBrandOwner(organization, () => {
    const crmUrl = buildAdminUrl(organization, CRM_HOME_PATH);
    const endsOnLabel = format(endsAt, TRIAL_END_DATE_FORMAT);
    const { subject, html } = crmTrialGrantedTemplate({
      organizationName: organization.name,
      trialDays,
      endsOnLabel,
      staffSeats,
      crmUrl,
    });
    return {
      subject,
      html,
      body: `Outfiqe gave ${organization.name} a free ${trialDays}-day trial of the CRM premium features, ending on ${endsOnLabel}: ${crmUrl}`,
    };
  });

const emailStaffPaused = async (
  organization: OrganizationRecord,
  { pausedMembers, revokedInviteCount }: TrimmedWorkspaceSeats,
): Promise<void> =>
  emailBrandOwner(organization, () => {
    const billingUrl = buildAdminUrl(organization, CRM_BILLING_PATH);
    const pausedMemberNames = pausedMembers.map(({ name }) => name);
    const { subject, html } = crmTrialStaffPausedTemplate({
      organizationName: organization.name,
      pausedMemberNames,
      revokedInviteCount,
      billingUrl,
    });
    return {
      subject,
      html,
      body: `The free trial of ${organization.name} has ended. These staff were paused: ${pausedMemberNames.join(", ")}. Choose a plan to bring them back: ${billingUrl}`,
    };
  });

const announceMembersPaused = async (
  organizationId: string,
  { pausedMembers }: TrimmedWorkspaceSeats,
): Promise<void> => {
  for (const { id: userId } of pausedMembers) {
    try {
      await eventBus.publish(DomainEvents.CRM_MEMBERSHIP_ENDED, { organizationId, userId });
    } catch (error) {
      logger.error(
        `Pausing staff ${userId} of organization ${organizationId} could not be announced: ${describeError(error)}`,
      );
    }
  }
};

const explainRefusedGrant = async (organizationId: string): Promise<AppError> => {
  const workspace = await crmOrganizationTrialRepository.findBrandWorkspaceStatus(organizationId);
  if (!workspace) return crmOrganizationTrialErrors.workspaceNotFound();
  if (!workspace.linkedBrandId) return crmOrganizationTrialErrors.notBrandWorkspace();
  if (workspace.hasSubscription) return crmOrganizationTrialErrors.hasSubscription();
  return crmOrganizationTrialErrors.trialAlreadyGiven();
};

const loadOrganizationListItem = async (organizationId: string): Promise<OrganizationListItem> => {
  const organization = await crmOrganizationRepository.findOrganizationListItem(organizationId);
  if (!organization) throw crmOrganizationTrialErrors.workspaceNotFound();
  return organization;
};

export const crmOrganizationTrialService = {
  async grantWorkspaceTrial(
    organizationId: string,
    { days, staffSeats }: { days: number; staffSeats: number },
    grantedById: string,
  ): Promise<TrialOutcome> {
    const grantedAt = new Date();
    const endsAt = addDays(grantedAt, days);

    const wasGranted = await crmOrganizationTrialRepository.grantTrialIfNeverGiven(organizationId, {
      endsAt,
      staffSeats,
      grantedById,
      grantedAt,
    });
    if (!wasGranted) throw await explainRefusedGrant(organizationId);

    const organization = await loadOrganizationListItem(organizationId);
    await emailTrialGranted(organization, { trialDays: days, endsAt, staffSeats });
    return { organization };
  },

  async endWorkspaceTrial(organizationId: string): Promise<EndedTrialOutcome> {
    const workspace = await crmOrganizationTrialRepository.findBrandWorkspaceStatus(organizationId);
    if (!workspace) throw crmOrganizationTrialErrors.workspaceNotFound();
    if (!workspace.linkedBrandId) throw crmOrganizationTrialErrors.notBrandWorkspace();

    const wasEnded = await crmOrganizationTrialRepository.endRunningTrial(
      organizationId,
      new Date(),
    );
    if (!wasEnded) throw crmOrganizationTrialErrors.noRunningTrial();

    const trimmedSeats = await crmOrganizationTrialService.trimWorkspaceToFreeTier(workspace);
    const organization = await loadOrganizationListItem(organizationId);
    return { organization, previousTrialEndsAt: workspace.trialEndsAt, trimmedSeats };
  },

  async trimWorkspaceToFreeTier(
    organization: OrganizationRecord,
  ): Promise<TrimmedWorkspaceSeats | null> {
    const trimmedSeats = await crmOrganizationTrialRepository.trimToFreeTierSeats(organization.id);
    if (!trimmedSeats) return null;

    await announceMembersPaused(organization.id, trimmedSeats);
    if (trimmedSeats.pausedMembers.length > 0) await emailStaffPaused(organization, trimmedSeats);
    return trimmedSeats;
  },
};
