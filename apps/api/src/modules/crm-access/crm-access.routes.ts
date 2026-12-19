import { Router } from "express";

import { rateLimit } from "#middlewares/rate-limit.js";
import { getAuthPrincipal, requireAuth } from "#middlewares/require-auth.js";
import { validate } from "#middlewares/validate.js";
import { AUDIT_READ_PERMISSION_KEY } from "#modules/crm-audit/crm-audit.constants.js";
import { requirePlatformRole } from "#modules/platform-access/platform-access.middleware.js";
import { requirePlatformNavItem } from "#modules/platform-nav-access/platform-nav-access.middleware.js";

import {
  CRM_INVITE_RATE_LIMIT_MAX_REQUESTS,
  CRM_INVITE_RATE_LIMIT_WINDOW_MS,
  CRM_ORGANIZATION_RATE_LIMIT_MAX_REQUESTS,
  CRM_ORGANIZATION_RATE_LIMIT_WINDOW_MS,
  CRM_OWNER_HANDOFF_RATE_LIMIT_MAX_REQUESTS,
  CRM_OWNER_HANDOFF_RATE_LIMIT_WINDOW_MS,
  CRM_OWNERSHIP_TRANSFER_RATE_LIMIT_MAX_REQUESTS,
  CRM_OWNERSHIP_TRANSFER_RATE_LIMIT_WINDOW_MS,
  CRM_ROLE_RATE_LIMIT_MAX_REQUESTS,
  CRM_ROLE_RATE_LIMIT_WINDOW_MS,
  CRM_TRIAL_RATE_LIMIT_MAX_REQUESTS,
  CRM_TRIAL_RATE_LIMIT_WINDOW_MS,
} from "./crm-access.constants.js";
import { crmAccessController } from "./crm-access.controller.js";
import {
  requireBrandOwnerInBrandWorkspace,
  requirePermission,
  resolveTenant,
} from "./crm-access.middleware.js";
import {
  acceptOrganizationInviteSchema,
  createOrganizationInviteSchema,
  createOrganizationSchema,
  createOwnershipTransferSchema,
  createRoleSchema,
  grantOrganizationTrialSchema,
  inviteIdParamsSchema,
  listOrganizationsQuerySchema,
  membershipIdParamsSchema,
  organizationIdParamsSchema,
  ownershipTransferIdParamsSchema,
  roleIdParamsSchema,
  suggestOrganizationQuerySchema,
  updateMembershipSchema,
  updateOrganizationSchema,
  updateRoleSchema,
} from "./crm-access.schemas.js";

const crmInviteRateLimit = rateLimit({
  namespace: "crm-invite",
  windowMs: CRM_INVITE_RATE_LIMIT_WINDOW_MS,
  max: CRM_INVITE_RATE_LIMIT_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
  message: "Too many invites sent. Please try again later.",
});

const crmOwnerHandoffRateLimit = rateLimit({
  namespace: "crm-owner-handoff",
  windowMs: CRM_OWNER_HANDOFF_RATE_LIMIT_WINDOW_MS,
  max: CRM_OWNER_HANDOFF_RATE_LIMIT_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
  message: "Too many hand-offs sent. Please try again later.",
});

const crmOrganizationRateLimit = rateLimit({
  namespace: "crm-organization-create",
  windowMs: CRM_ORGANIZATION_RATE_LIMIT_WINDOW_MS,
  max: CRM_ORGANIZATION_RATE_LIMIT_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
  message: "Too many organizations created. Please try again later.",
});

const crmOwnershipTransferRateLimit = rateLimit({
  namespace: "crm-ownership-transfer",
  windowMs: CRM_OWNERSHIP_TRANSFER_RATE_LIMIT_WINDOW_MS,
  max: CRM_OWNERSHIP_TRANSFER_RATE_LIMIT_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
  message: "Too many ownership transfers requested. Please try again later.",
});

const crmRoleRateLimit = rateLimit({
  namespace: "crm-role-mutation",
  windowMs: CRM_ROLE_RATE_LIMIT_WINDOW_MS,
  max: CRM_ROLE_RATE_LIMIT_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
  message: "Too many role changes. Please try again later.",
});

const crmTrialRateLimit = rateLimit({
  namespace: "crm-workspace-trial",
  windowMs: CRM_TRIAL_RATE_LIMIT_WINDOW_MS,
  max: CRM_TRIAL_RATE_LIMIT_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
  message: "Too many free trial changes. Please try again later.",
});

export const crmAccessRoutes = Router();

const requireOrganizationsRead = [
  ...requirePlatformRole("platform:organizations:read", "platform:organizations:manage"),
  requirePlatformNavItem("organizations"),
];
const requireOrganizationsMutationAdmin = [
  ...requirePlatformRole("platform:organizations:manage"),
  requirePlatformNavItem("organizations"),
];

crmAccessRoutes.get(
  "/organizations",
  ...requireOrganizationsRead,
  validate({ query: listOrganizationsQuerySchema }),
  crmAccessController.listOrganizations,
);
crmAccessRoutes.get(
  "/organizations/suggest",
  ...requireOrganizationsRead,
  validate({ query: suggestOrganizationQuerySchema }),
  crmAccessController.suggestOrganization,
);
crmAccessRoutes.post(
  "/organizations",
  ...requireOrganizationsMutationAdmin,
  crmOrganizationRateLimit,
  validate({ body: createOrganizationSchema }),
  crmAccessController.createOrganization,
);
crmAccessRoutes.post(
  "/organizations/:organizationId/trial",
  ...requireOrganizationsMutationAdmin,
  crmTrialRateLimit,
  validate({ params: organizationIdParamsSchema, body: grantOrganizationTrialSchema }),
  crmAccessController.grantOrganizationTrial,
);
crmAccessRoutes.post(
  "/organizations/:organizationId/owner-handoff",
  ...requireOrganizationsMutationAdmin,
  crmOwnerHandoffRateLimit,
  validate({ params: organizationIdParamsSchema }),
  crmAccessController.sendOrganizationOwnerHandoff,
);
crmAccessRoutes.delete(
  "/organizations/:organizationId/trial",
  ...requireOrganizationsMutationAdmin,
  crmTrialRateLimit,
  validate({ params: organizationIdParamsSchema }),
  crmAccessController.endOrganizationTrial,
);

crmAccessRoutes.get("/my-workspaces", requireAuth, crmAccessController.listMyWorkspaces);

crmAccessRoutes.use(resolveTenant, requireAuth);

crmAccessRoutes.get(
  "/organization",
  requirePermission("org:read"),
  crmAccessController.getOrganization,
);
crmAccessRoutes.get(
  "/organization/impersonation-log",
  requirePermission(AUDIT_READ_PERMISSION_KEY),
  crmAccessController.listImpersonationLog,
);
crmAccessRoutes.post(
  "/organization/end-impersonation",
  requirePermission("org:update"),
  crmAccessController.endImpersonation,
);
crmAccessRoutes.patch(
  "/organization",
  requirePermission("org:update"),
  crmRoleRateLimit,
  validate({ body: updateOrganizationSchema }),
  crmAccessController.updateOrganization,
);

crmAccessRoutes.get("/permissions", crmAccessController.listPermissions);

crmAccessRoutes.get("/roles", requirePermission("roles:read"), crmAccessController.listRoles);
crmAccessRoutes.post(
  "/roles",
  requirePermission("roles:manage"),
  requireBrandOwnerInBrandWorkspace,
  crmRoleRateLimit,
  validate({ body: createRoleSchema }),
  crmAccessController.createRole,
);
crmAccessRoutes.patch(
  "/roles/:roleId",
  requirePermission("roles:manage"),
  requireBrandOwnerInBrandWorkspace,
  crmRoleRateLimit,
  validate({ params: roleIdParamsSchema, body: updateRoleSchema }),
  crmAccessController.updateRole,
);
crmAccessRoutes.delete(
  "/roles/:roleId",
  requirePermission("roles:manage"),
  requireBrandOwnerInBrandWorkspace,
  crmRoleRateLimit,
  validate({ params: roleIdParamsSchema }),
  crmAccessController.deleteRole,
);

crmAccessRoutes.get("/members", requirePermission("members:read"), crmAccessController.listMembers);
crmAccessRoutes.patch(
  "/members/:membershipId",
  requirePermission("members:manage"),
  requireBrandOwnerInBrandWorkspace,
  crmRoleRateLimit,
  validate({ params: membershipIdParamsSchema, body: updateMembershipSchema }),
  crmAccessController.updateMember,
);

crmAccessRoutes.get(
  "/invites",
  requirePermission("members:invite"),
  crmAccessController.listInvites,
);
crmAccessRoutes.post(
  "/invites",
  requirePermission("members:invite"),
  requireBrandOwnerInBrandWorkspace,
  crmInviteRateLimit,
  validate({ body: createOrganizationInviteSchema }),
  crmAccessController.createInvite,
);
crmAccessRoutes.delete(
  "/invites/:inviteId",
  requirePermission("members:invite"),
  requireBrandOwnerInBrandWorkspace,
  validate({ params: inviteIdParamsSchema }),
  crmAccessController.revokeInvite,
);

crmAccessRoutes.post(
  "/invites/accept",
  validate({ body: acceptOrganizationInviteSchema }),
  crmAccessController.acceptInvite,
);

crmAccessRoutes.post(
  "/ownership-transfer",
  requirePermission("org:transfer_ownership"),
  crmOwnershipTransferRateLimit,
  validate({ body: createOwnershipTransferSchema }),
  crmAccessController.createOwnershipTransfer,
);
crmAccessRoutes.post(
  "/ownership-transfer/:requestId/accept",
  validate({ params: ownershipTransferIdParamsSchema }),
  crmAccessController.acceptOwnershipTransfer,
);
crmAccessRoutes.post(
  "/ownership-transfer/:requestId/decline",
  validate({ params: ownershipTransferIdParamsSchema }),
  crmAccessController.declineOwnershipTransfer,
);
crmAccessRoutes.delete(
  "/ownership-transfer/:requestId",
  requirePermission("org:transfer_ownership"),
  validate({ params: ownershipTransferIdParamsSchema }),
  crmAccessController.revokeOwnershipTransfer,
);
