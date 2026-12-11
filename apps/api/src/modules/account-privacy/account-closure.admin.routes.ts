import { Router } from "express";

import { validate } from "#middlewares/validate.js";
import { platformGuards } from "#modules/platform-access/platform-access.guards.js";

import { accountClosureAdminController } from "./account-closure.admin.controller.js";
import {
  cancelClosureRequestSchema,
  closureRequestIdParamSchema,
  completeClosureRequestSchema,
  identityRecordParamSchema,
  listClosureRequestsQuerySchema,
  revokeClosurePayoutLinkSchema,
} from "./account-privacy.schemas.js";

export const accountClosureAdminRoutes = Router();

accountClosureAdminRoutes.get(
  "/account-closure-requests",
  ...platformGuards.complianceRead,
  validate({ query: listClosureRequestsQuerySchema }),
  accountClosureAdminController.list,
);

accountClosureAdminRoutes.post(
  "/account-closure-requests/:requestId/complete",
  ...platformGuards.complianceManage,
  validate({ params: closureRequestIdParamSchema, body: completeClosureRequestSchema }),
  accountClosureAdminController.complete,
);

accountClosureAdminRoutes.post(
  "/account-closure-requests/:requestId/cancel",
  ...platformGuards.complianceManage,
  validate({ params: closureRequestIdParamSchema, body: cancelClosureRequestSchema }),
  accountClosureAdminController.cancel,
);

accountClosureAdminRoutes.get(
  "/account-closure-requests/:requestId/erasure",
  ...platformGuards.complianceRead,
  validate({ params: closureRequestIdParamSchema }),
  accountClosureAdminController.erasureProgress,
);

accountClosureAdminRoutes.post(
  "/account-closure-requests/:requestId/erasure/retry",
  ...platformGuards.complianceManage,
  validate({ params: closureRequestIdParamSchema }),
  accountClosureAdminController.retryErasure,
);

accountClosureAdminRoutes.post(
  "/account-closure-requests/:requestId/payout-detail-link",
  ...platformGuards.complianceManage,
  validate({ params: closureRequestIdParamSchema }),
  accountClosureAdminController.issuePayoutDetailLink,
);

accountClosureAdminRoutes.post(
  "/account-closure-requests/:requestId/payout-detail-link/revoke",
  ...platformGuards.complianceManage,
  validate({ params: closureRequestIdParamSchema, body: revokeClosurePayoutLinkSchema }),
  accountClosureAdminController.revokePayoutDetailLink,
);

accountClosureAdminRoutes.get(
  "/closed-account-identities/:userId",
  ...platformGuards.identityRecordsRead,
  validate({ params: identityRecordParamSchema }),
  accountClosureAdminController.readIdentityRecord,
);
