import { Router } from "express";

import { validate } from "#middlewares/validate.js";
import { platformGuards } from "#modules/platform-access/platform-access.guards.js";

import { policyAdminController } from "./policy.admin.controller.js";
import {
  adminAcceptancesQuerySchema,
  createDraftSchema,
  documentTypeParamSchema,
  publishVersionSchema,
  updateDraftSchema,
  versionHistoryQuerySchema,
  versionIdParamSchema,
} from "./policy.schemas.js";

export const policyAdminRoutes = Router();

policyAdminRoutes.get(
  "/policies/acceptances",
  ...platformGuards.complianceRead,
  validate({ query: adminAcceptancesQuerySchema }),
  policyAdminController.listAcceptances,
);
policyAdminRoutes.get(
  "/policies/acceptance-counts",
  ...platformGuards.complianceRead,
  policyAdminController.countAcceptances,
);
policyAdminRoutes.get(
  "/policies/versions/:versionId",
  ...platformGuards.complianceRead,
  validate({ params: versionIdParamSchema }),
  policyAdminController.getVersion,
);
policyAdminRoutes.patch(
  "/policies/versions/:versionId",
  ...platformGuards.complianceManage,
  validate({ params: versionIdParamSchema, body: updateDraftSchema }),
  policyAdminController.updateDraft,
);
policyAdminRoutes.delete(
  "/policies/versions/:versionId",
  ...platformGuards.complianceManage,
  validate({ params: versionIdParamSchema }),
  policyAdminController.deleteDraft,
);
policyAdminRoutes.post(
  "/policies/versions/:versionId/publish",
  ...platformGuards.complianceManage,
  validate({ params: versionIdParamSchema, body: publishVersionSchema }),
  policyAdminController.publish,
);
policyAdminRoutes.get(
  "/policies/:documentType/versions",
  ...platformGuards.complianceRead,
  validate({ params: documentTypeParamSchema, query: versionHistoryQuerySchema }),
  policyAdminController.listVersions,
);
policyAdminRoutes.post(
  "/policies/:documentType/versions",
  ...platformGuards.complianceManage,
  validate({ params: documentTypeParamSchema, body: createDraftSchema }),
  policyAdminController.createDraft,
);
