import type { Request, Response } from "express";

import { sendSuccess } from "#lib/api-response.utils.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";

import { policyAcceptanceService } from "./acceptance.service.js";
import { policyErrors } from "./policy.errors.js";
import type {
  AcceptPoliciesBody,
  DocumentTypeParam,
  OwnAcceptancesQuery,
  OwnStatusQuery,
  PublicVersionParam,
  VersionHistoryQuery,
} from "./policy.schemas.js";
import { policyService } from "./policy.service.js";
import { toAcceptanceRequestContext } from "./policy.utils.js";

export const policyController = {
  async listCurrent(_req: Request, res: Response) {
    sendSuccess(res, await policyService.listCurrent(), "Current documents.");
  },

  async getCurrent(_req: Request, res: Response) {
    const { documentType } = validated.params<DocumentTypeParam>(res);
    sendSuccess(res, await policyService.getCurrent(documentType), "Current document.");
  },

  async listHistory(_req: Request, res: Response) {
    const { documentType } = validated.params<DocumentTypeParam>(res);
    const query = validated.query<VersionHistoryQuery>(res);
    sendSuccess(res, await policyService.listHistory(documentType, query), "Document history.");
  },

  async getVersion(_req: Request, res: Response) {
    const { documentType, versionNumber } = validated.params<PublicVersionParam>(res);
    const version = await policyService.getVersion(documentType, versionNumber);
    sendSuccess(res, version, "Document version.");
  },

  async getMyStatus(_req: Request, res: Response) {
    const { audience } = validated.query<OwnStatusQuery>(res);
    const status = await policyAcceptanceService.getStatus(requireAuthPrincipal(res), audience);
    sendSuccess(res, status, "Agreement status.");
  },

  async listMyAcceptances(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const query = validated.query<OwnAcceptancesQuery>(res);
    const page = await policyAcceptanceService.listOwnAcceptances(userId, query);
    sendSuccess(res, page, "Your accepted documents.");
  },

  async accept(req: Request, res: Response) {
    const principal = requireAuthPrincipal(res);
    if (principal.impersonation) throw policyErrors.impersonationForbidden();

    const status = await policyAcceptanceService.accept(
      principal,
      validated.body<AcceptPoliciesBody>(res),
      toAcceptanceRequestContext(req),
    );
    sendSuccess(res, status, "Thanks, your acceptance is recorded.");
  },
};
