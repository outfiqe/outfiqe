import type { NextFunction, Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { describeRouteHandler } from "#lib/route-docs.utils.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { getResolvedOrganization } from "#modules/crm-access/crm-access.middleware.js";

import { policyAcceptanceService } from "./acceptance.service.js";
import { POLICY_AUDIENCE, type PolicyAudience } from "./policy.constants.js";
import { policyErrors } from "./policy.errors.js";

const isBrandWorkspaceRequest = (res: Response): boolean => res.locals.brandWorkspace !== undefined;

const hasPendingWorkspaceBrandAgreements = async (res: Response): Promise<boolean> => {
  const { linkedBrandId } = getResolvedOrganization(res);
  if (!linkedBrandId) return true;
  const pendingBrandDocuments =
    await policyAcceptanceService.listPendingBrandDocumentsForBrand(linkedBrandId);
  return pendingBrandDocuments.length > 0;
};

export const requireAcceptedPolicies = (audiences: readonly PolicyAudience[]) => {
  const enforceAcceptedPolicies = async (_req: Request, res: Response, next: NextFunction) => {
    const pendingDocuments = await policyAcceptanceService.listPendingDocuments(
      requireAuthPrincipal(res),
      audiences,
    );
    if (pendingDocuments.length > 0) {
      return next(policyErrors.agreementRequired(pendingDocuments, HTTP_STATUS.FORBIDDEN));
    }
    const needsWorkspaceBrandCheck =
      isBrandWorkspaceRequest(res) && audiences.includes(POLICY_AUDIENCE.BRAND);
    if (needsWorkspaceBrandCheck && (await hasPendingWorkspaceBrandAgreements(res))) {
      return next(policyErrors.brandAgreementPending());
    }
    next();
  };

  return describeRouteHandler(enforceAcceptedPolicies, { kind: "policy-agreement", audiences });
};
