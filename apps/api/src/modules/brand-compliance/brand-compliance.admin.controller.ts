import type { Request, Response } from "express";

import { sendSuccess } from "#lib/api-response.utils.js";
import { validated } from "#middlewares/validate.js";
import { getPlatformPrincipal } from "#modules/platform-access/platform-access.middleware.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { platformAudit } from "#modules/platform-audit/platform-audit.service.js";

import { brandComplianceAdminService } from "./brand-compliance.admin.service.js";
import {
  BRAND_AUDIT_TARGET_TYPE,
  SELLING_ENFORCEMENT_AUDIT_TARGET_TYPE,
} from "./brand-compliance.constants.js";
import type {
  ApproveVerificationBody,
  BrandDocumentParam,
  BrandIdParam,
  ListVerificationsQuery,
  RejectVerificationBody,
  ReopenVerificationBody,
  SellingEnforcementBody,
} from "./brand-compliance.schemas.js";
import { BRAND_SELLING_ENFORCEMENT_KEY } from "./selling-hold.constants.js";
import { sendDocumentDownload } from "./verification-document.http.js";
import { verificationDocumentService } from "./verification-document.service.js";

type BrandAudit = {
  action: string;
  summary: string;
  brandId: string;
  metadata?: Record<string, string>;
};

const recordBrandAudit = (
  req: Request,
  res: Response,
  { action, summary, brandId, metadata }: BrandAudit,
) =>
  platformAudit.record({
    actorUserId: getPlatformPrincipal(res).actorUserId,
    action,
    summary,
    targetType: BRAND_AUDIT_TARGET_TYPE,
    targetId: brandId,
    ipAddress: req.ip ?? null,
    metadata,
  });

export const brandComplianceAdminController = {
  async listVerifications(_req: Request, res: Response) {
    const query = validated.query<ListVerificationsQuery>(res);
    const page = await brandComplianceAdminService.listVerifications(query);
    sendSuccess(res, page, "Brand verifications.");
  },

  async getDetail(_req: Request, res: Response) {
    const { brandId } = validated.params<BrandIdParam>(res);
    const detail = await brandComplianceAdminService.getDetail(brandId);
    sendSuccess(res, detail, "Brand verification.");
  },

  async downloadDocument(req: Request, res: Response) {
    const { brandId, documentId } = validated.params<BrandDocumentParam>(res);
    const document = await verificationDocumentService.download(brandId, documentId);
    await recordBrandAudit(req, res, {
      action: PLATFORM_AUDIT_ACTION.BRAND_VERIFICATION_DOCUMENT_DOWNLOADED,
      summary: "Downloaded a brand verification document",
      brandId,
      metadata: { documentId },
    });
    sendDocumentDownload(res, document);
  },

  async approve(req: Request, res: Response) {
    const { brandId } = validated.params<BrandIdParam>(res);
    const { submittedAt, note } = validated.body<ApproveVerificationBody>(res);
    const { name } = await brandComplianceAdminService.approve({
      brandId,
      submittedAt,
      note,
      reviewerUserId: getPlatformPrincipal(res).actorUserId,
    });
    await recordBrandAudit(req, res, {
      action: PLATFORM_AUDIT_ACTION.BRAND_VERIFICATION_APPROVED,
      summary: `Verified the business details of ${name}`,
      brandId,
      metadata: { note },
    });
    sendSuccess(res, null, "Verification approved.");
  },

  async reject(req: Request, res: Response) {
    const { brandId } = validated.params<BrandIdParam>(res);
    const { submittedAt, reason } = validated.body<RejectVerificationBody>(res);
    const { name } = await brandComplianceAdminService.reject({
      brandId,
      submittedAt,
      reason,
      reviewerUserId: getPlatformPrincipal(res).actorUserId,
    });
    await recordBrandAudit(req, res, {
      action: PLATFORM_AUDIT_ACTION.BRAND_VERIFICATION_REJECTED,
      summary: `Rejected the business details of ${name}`,
      brandId,
      metadata: { reason },
    });
    sendSuccess(res, null, "Verification rejected.");
  },

  async reopen(req: Request, res: Response) {
    const { brandId } = validated.params<BrandIdParam>(res);
    const { reason } = validated.body<ReopenVerificationBody>(res);
    const { name } = await brandComplianceAdminService.reopen(brandId);
    await recordBrandAudit(req, res, {
      action: PLATFORM_AUDIT_ACTION.BRAND_VERIFICATION_REOPENED,
      summary: `Reopened the verification of ${name}`,
      brandId,
      metadata: reason ? { reason } : undefined,
    });
    sendSuccess(res, null, "Verification reopened.");
  },

  async getEnforcement(_req: Request, res: Response) {
    const readiness = await brandComplianceAdminService.getEnforcementReadiness();
    sendSuccess(res, readiness, "Selling requirements.");
  },

  async setEnforcement(req: Request, res: Response) {
    const { enforced } = validated.body<SellingEnforcementBody>(res);
    const { actorUserId } = getPlatformPrincipal(res);
    const readiness = await brandComplianceAdminService.setEnforcement(enforced, actorUserId);
    await platformAudit.record({
      actorUserId,
      action: PLATFORM_AUDIT_ACTION.SELLING_REQUIREMENTS_CHANGED,
      summary: `Turned brand selling requirements ${enforced ? "on" : "off"}`,
      targetType: SELLING_ENFORCEMENT_AUDIT_TARGET_TYPE,
      targetId: BRAND_SELLING_ENFORCEMENT_KEY,
      ipAddress: req.ip ?? null,
      metadata: { enforced },
    });
    sendSuccess(res, readiness, "Selling requirements updated.");
  },
};
