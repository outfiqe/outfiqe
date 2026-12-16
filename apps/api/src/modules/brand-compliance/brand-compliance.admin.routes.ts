import { Router } from "express";

import { validate } from "#middlewares/validate.js";
import { platformGuards } from "#modules/platform-access/platform-access.guards.js";

import { brandComplianceAdminController } from "./brand-compliance.admin.controller.js";
import {
  approveVerificationSchema,
  brandDocumentParamSchema,
  brandIdParamSchema,
  listVerificationsQuerySchema,
  rejectVerificationSchema,
  reopenVerificationSchema,
  sellingEnforcementSchema,
} from "./brand-compliance.schemas.js";

export const brandComplianceAdminRoutes = Router();

brandComplianceAdminRoutes.get(
  "/brand-compliance/verifications",
  ...platformGuards.complianceRead,
  validate({ query: listVerificationsQuerySchema }),
  brandComplianceAdminController.listVerifications,
);
brandComplianceAdminRoutes.get(
  "/brand-compliance/enforcement",
  ...platformGuards.complianceRead,
  brandComplianceAdminController.getEnforcement,
);
brandComplianceAdminRoutes.put(
  "/brand-compliance/enforcement",
  ...platformGuards.complianceManage,
  validate({ body: sellingEnforcementSchema }),
  brandComplianceAdminController.setEnforcement,
);
brandComplianceAdminRoutes.get(
  "/brand-compliance/brands/:brandId",
  ...platformGuards.complianceRead,
  validate({ params: brandIdParamSchema }),
  brandComplianceAdminController.getDetail,
);
brandComplianceAdminRoutes.get(
  "/brand-compliance/brands/:brandId/documents/:documentId",
  ...platformGuards.complianceRead,
  validate({ params: brandDocumentParamSchema }),
  brandComplianceAdminController.downloadDocument,
);
brandComplianceAdminRoutes.post(
  "/brand-compliance/brands/:brandId/approve",
  ...platformGuards.complianceManage,
  validate({ params: brandIdParamSchema, body: approveVerificationSchema }),
  brandComplianceAdminController.approve,
);
brandComplianceAdminRoutes.post(
  "/brand-compliance/brands/:brandId/reject",
  ...platformGuards.complianceManage,
  validate({ params: brandIdParamSchema, body: rejectVerificationSchema }),
  brandComplianceAdminController.reject,
);
brandComplianceAdminRoutes.post(
  "/brand-compliance/brands/:brandId/reopen",
  ...platformGuards.complianceManage,
  validate({ params: brandIdParamSchema, body: reopenVerificationSchema }),
  brandComplianceAdminController.reopen,
);
