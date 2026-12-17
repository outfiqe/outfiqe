import logger from "#lib/winston.utils.js";
import { describeError } from "#redis/redis.utils.js";

import { TRIAL_EXPIRY_SWEEP_BATCH_SIZE } from "../crm-access.constants.js";
import { crmOrganizationRepository } from "./organization.repository.js";
import { crmOrganizationTrialRepository } from "./organization-trial.repository.js";
import { crmOrganizationTrialService } from "./organization-trial.service.js";

export const runCrmTrialExpirySweep = async (): Promise<{
  workspacesTrimmed: number;
  membersPaused: number;
}> => {
  const organizationIds = await crmOrganizationTrialRepository.findOrganizationIdsDueForSeatTrim(
    new Date(),
    TRIAL_EXPIRY_SWEEP_BATCH_SIZE,
  );

  let workspacesTrimmed = 0;
  let membersPaused = 0;
  for (const organizationId of organizationIds) {
    try {
      const organization = await crmOrganizationRepository.findOrganizationById(organizationId);
      if (!organization) continue;

      const trimmedSeats = await crmOrganizationTrialService.trimWorkspaceToFreeTier(organization);
      if (!trimmedSeats) continue;

      workspacesTrimmed += 1;
      membersPaused += trimmedSeats.pausedMembers.length;
    } catch (error) {
      logger.error(
        `Trial expiry sweep failed for organization ${organizationId}: ${describeError(error)}`,
      );
    }
  }

  return { workspacesTrimmed, membersPaused };
};
