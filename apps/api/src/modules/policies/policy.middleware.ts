import type { NextFunction, Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { describeRouteHandler } from "#lib/route-docs.utils.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";

import { policyAcceptanceService } from "./acceptance.service.js";
import type { PolicyAudience } from "./policy.constants.js";
import { policyErrors } from "./policy.errors.js";

export const requireAcceptedPolicies = (audiences: readonly PolicyAudience[]) => {
  const enforceAcceptedPolicies = async (_req: Request, res: Response, next: NextFunction) => {
    const pendingDocuments = await policyAcceptanceService.listPendingDocuments(
      requireAuthPrincipal(res),
      audiences,
    );
    if (pendingDocuments.length > 0) {
      return next(policyErrors.agreementRequired(pendingDocuments, HTTP_STATUS.FORBIDDEN));
    }
    next();
  };

  return describeRouteHandler(enforceAcceptedPolicies, { kind: "policy-agreement", audiences });
};
