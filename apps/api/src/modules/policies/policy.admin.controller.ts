import type { Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { validated } from "#middlewares/validate.js";
import { getPlatformPrincipal } from "#modules/platform-access/platform-access.middleware.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { platformAudit } from "#modules/platform-audit/platform-audit.service.js";

import { policyAdminService } from "./policy.admin.service.js";
import { POLICY_VERSION_AUDIT_TARGET_TYPE } from "./policy.constants.js";
import type {
  AdminAcceptancesQuery,
  CreateDraftBody,
  DocumentTypeParam,
  PublishVersionBody,
  UpdateDraftBody,
  VersionHistoryQuery,
  VersionIdParam,
} from "./policy.schemas.js";
import type { AdminPolicyVersion } from "./policy.types.js";

type VersionAudit = {
  action: string;
  summaryVerb: string;
  version: AdminPolicyVersion;
};

const recordVersionAudit = (
  req: Request,
  res: Response,
  { action, summaryVerb, version }: VersionAudit,
) => {
  const { id, documentType, versionNumber, effectiveAt } = version;
  return platformAudit.record({
    actorUserId: getPlatformPrincipal(res).actorUserId,
    action,
    summary: `${summaryVerb} ${documentType} version ${versionNumber}`,
    targetType: POLICY_VERSION_AUDIT_TARGET_TYPE,
    targetId: id,
    ipAddress: req.ip ?? null,
    metadata: { documentType, versionNumber, effectiveAt },
  });
};

export const policyAdminController = {
  async listVersions(_req: Request, res: Response) {
    const { documentType } = validated.params<DocumentTypeParam>(res);
    const query = validated.query<VersionHistoryQuery>(res);
    const page = await policyAdminService.listVersions(documentType, query);
    sendSuccess(res, page, "Document versions.");
  },

  async getVersion(_req: Request, res: Response) {
    const { versionId } = validated.params<VersionIdParam>(res);
    sendSuccess(res, await policyAdminService.getVersion(versionId), "Document version.");
  },

  async createDraft(req: Request, res: Response) {
    const { documentType } = validated.params<DocumentTypeParam>(res);
    const draft = await policyAdminService.createDraft(
      documentType,
      validated.body<CreateDraftBody>(res),
      getPlatformPrincipal(res).actorUserId,
    );
    await recordVersionAudit(req, res, {
      action: PLATFORM_AUDIT_ACTION.POLICY_DRAFT_CREATED,
      summaryVerb: "Created a draft of",
      version: draft,
    });
    sendSuccess(res, draft, "Draft created.", HTTP_STATUS.CREATED);
  },

  async updateDraft(req: Request, res: Response) {
    const { versionId } = validated.params<VersionIdParam>(res);
    const draft = await policyAdminService.updateDraft(
      versionId,
      validated.body<UpdateDraftBody>(res),
    );
    await recordVersionAudit(req, res, {
      action: PLATFORM_AUDIT_ACTION.POLICY_DRAFT_UPDATED,
      summaryVerb: "Edited the draft of",
      version: draft,
    });
    sendSuccess(res, draft, "Draft saved.");
  },

  async deleteDraft(req: Request, res: Response) {
    const { versionId } = validated.params<VersionIdParam>(res);
    const draft = await policyAdminService.deleteDraft(versionId);
    await recordVersionAudit(req, res, {
      action: PLATFORM_AUDIT_ACTION.POLICY_DRAFT_DELETED,
      summaryVerb: "Deleted the draft of",
      version: draft,
    });
    sendSuccess(res, null, "Draft deleted.");
  },

  async publish(req: Request, res: Response) {
    const { versionId } = validated.params<VersionIdParam>(res);
    const { effectiveAt } = validated.body<PublishVersionBody>(res);
    const version = await policyAdminService.publish(
      versionId,
      effectiveAt,
      getPlatformPrincipal(res).actorUserId,
    );
    await recordVersionAudit(req, res, {
      action: PLATFORM_AUDIT_ACTION.POLICY_VERSION_PUBLISHED,
      summaryVerb: "Published",
      version,
    });
    sendSuccess(res, version, "Version published.");
  },

  async listAcceptances(_req: Request, res: Response) {
    const query = validated.query<AdminAcceptancesQuery>(res);
    const page = await policyAdminService.listAcceptances(query);
    sendSuccess(res, page, "Acceptance records.");
  },

  async countAcceptances(_req: Request, res: Response) {
    sendSuccess(res, await policyAdminService.countAcceptances(), "Acceptance counts.");
  },
};
