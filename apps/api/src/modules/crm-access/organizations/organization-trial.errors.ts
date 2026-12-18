import { HTTP_STATUS } from "#constants/http.constants.js";
import { AppError } from "#middlewares/error-handler.js";

export const crmOrganizationTrialErrors = {
  workspaceNotFound: () =>
    new AppError("ORGANIZATION_NOT_FOUND", "Workspace not found.", HTTP_STATUS.NOT_FOUND),

  notBrandWorkspace: () =>
    new AppError(
      "NOT_BRAND_WORKSPACE",
      "Free trials can only be given to a brand's workspace.",
      HTTP_STATUS.CONFLICT,
    ),

  trialAlreadyGiven: () =>
    new AppError(
      "TRIAL_ALREADY_GIVEN",
      "This workspace has already had its free trial.",
      HTTP_STATUS.CONFLICT,
    ),

  hasSubscription: () =>
    new AppError(
      "WORKSPACE_HAS_SUBSCRIPTION",
      "This workspace already has a subscription, so it can't be given a free trial.",
      HTTP_STATUS.CONFLICT,
    ),

  noRunningTrial: () =>
    new AppError(
      "NO_RUNNING_TRIAL",
      "This workspace has no running free trial to end.",
      HTTP_STATUS.CONFLICT,
    ),
};
