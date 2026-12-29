import type { NextFunction, Request, Response } from "express";

import { env } from "#config/env.config.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { UserRole } from "#generated/prisma/enums.js";
import { describeRouteHandler } from "#lib/route-docs.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { requireRole } from "#middlewares/require-role.js";
import { OWNER_ONLY_ATTEMPT } from "#modules/brand-activity/brand-activity.constants.js";
import { brandActivityRecorder } from "#modules/brand-activity/brand-activity.recorder.js";
import { brandRepository } from "#modules/brands/brand.repository.js";
import { platformAccessService } from "#modules/platform-access/platform-access.service.js";

import { crmAccessErrors } from "./crm-access.errors.js";
import { crmAccessRepository } from "./crm-access.repository.js";
import { crmAccessService } from "./crm-access.service.js";
import type { MembershipWithRole, OrganizationRecord } from "./crm-access.types.js";
import { extractSubdomain, resolveTenantHostname } from "./crm-access.utils.js";

const FORBIDDEN_MESSAGE = "You do not have permission to do this.";

export const resolveTenant = async (req: Request, res: Response, next: NextFunction) => {
  const hostname = resolveTenantHostname(req.get("x-forwarded-host"), req.hostname);
  const subdomain = extractSubdomain(hostname, env.TENANT_BASE_DOMAIN);

  const organization = subdomain
    ? await crmAccessRepository.findOrganizationBySubdomain(subdomain)
    : await crmAccessRepository.findPlatformOrganization();

  if (!organization) {
    return next(
      new AppError(
        "ORGANIZATION_NOT_FOUND",
        "No CRM organization is configured.",
        HTTP_STATUS.NOT_FOUND,
      ),
    );
  }

  res.locals.crmOrganization = organization;
  next();
};

describeRouteHandler(resolveTenant, { kind: "tenant" });

export const getResolvedOrganization = (res: Response): OrganizationRecord => {
  const organization = res.locals.crmOrganization as OrganizationRecord | undefined;
  if (!organization) throw new Error("reached without a resolved CRM organization");
  return organization;
};

export const hasCrmPermission = (
  { superAdminMembershipId }: { superAdminMembershipId: string | null },
  { id, role }: { id: string; role: { permissionKeys: string[] } },
  permissionKey: string,
): boolean => superAdminMembershipId === id || role.permissionKeys.includes(permissionKey);

export const requirePermission = (permissionKey: string) => {
  const enforcePermission = async (_req: Request, res: Response, next: NextFunction) => {
    const principal = requireAuthPrincipal(res);
    const organization = getResolvedOrganization(res);

    const membership = await crmAccessRepository.findMembershipByUserAndOrg(
      principal.userId,
      organization.id,
    );

    if (!membership || membership.status !== "ACTIVE") {
      return next(new AppError("FORBIDDEN", FORBIDDEN_MESSAGE, HTTP_STATUS.FORBIDDEN));
    }

    if (!hasCrmPermission(organization, membership, permissionKey)) {
      return next(new AppError("FORBIDDEN", FORBIDDEN_MESSAGE, HTTP_STATUS.FORBIDDEN));
    }

    res.locals.crmMembership = membership;
    next();
  };

  return describeRouteHandler(enforcePermission, {
    kind: "crm-permission",
    acceptedKeys: [permissionKey],
  });
};

export const requireAnyPermission = (permissionKeys: string[]) => {
  const enforceAnyPermission = async (_req: Request, res: Response, next: NextFunction) => {
    const principal = requireAuthPrincipal(res);
    const organization = getResolvedOrganization(res);

    const membership = await crmAccessRepository.findMembershipByUserAndOrg(
      principal.userId,
      organization.id,
    );

    if (!membership || membership.status !== "ACTIVE") {
      return next(new AppError("FORBIDDEN", FORBIDDEN_MESSAGE, HTTP_STATUS.FORBIDDEN));
    }

    const isSuperAdmin = organization.superAdminMembershipId === membership.id;
    const holdsAnyKey = permissionKeys.some((key) => membership.role.permissionKeys.includes(key));
    if (!isSuperAdmin && !holdsAnyKey) {
      return next(new AppError("FORBIDDEN", FORBIDDEN_MESSAGE, HTTP_STATUS.FORBIDDEN));
    }

    res.locals.crmMembership = membership;
    next();
  };

  return describeRouteHandler(enforceAnyPermission, {
    kind: "crm-permission",
    acceptedKeys: permissionKeys,
  });
};

export const requireBrandOwnerInBrandWorkspace = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  const { linkedBrandId } = getResolvedOrganization(res);
  if (!linkedBrandId) return next();

  const { userId } = requireAuthPrincipal(res);
  const brandOwnerUserId = await brandRepository.findOwnerUserId(linkedBrandId);
  if (brandOwnerUserId === userId) return next();

  await brandActivityRecorder.recordDeniedAccess({
    brandId: linkedBrandId,
    userId,
    attemptedPermission: OWNER_ONLY_ATTEMPT,
  });
  next(crmAccessErrors.brandOwnerOnly());
};

const requireBrandOwnerRole = requireRole(UserRole.BRAND_OWNER);

const resolveRequestSubdomain = (req: Request): string | null =>
  extractSubdomain(
    resolveTenantHostname(req.get("x-forwarded-host"), req.hostname),
    env.TENANT_BASE_DOMAIN,
  );

export const resolveBrandWorkspace = async (req: Request, res: Response, next: NextFunction) => {
  const subdomain = resolveRequestSubdomain(req);
  if (!subdomain) return next();

  const organization = await crmAccessRepository.findOrganizationBySubdomain(subdomain);
  if (!organization) {
    return next(
      new AppError(
        "ORGANIZATION_NOT_FOUND",
        "No CRM organization is configured.",
        HTTP_STATUS.NOT_FOUND,
      ),
    );
  }
  if (!organization.linkedBrandId) {
    return next(new AppError("FORBIDDEN", FORBIDDEN_MESSAGE, HTTP_STATUS.FORBIDDEN));
  }

  const { userId } = requireAuthPrincipal(res);
  const membership = await crmAccessRepository.findMembershipByUserAndOrg(userId, organization.id);
  if (!membership || membership.status !== "ACTIVE") {
    return next(new AppError("FORBIDDEN", FORBIDDEN_MESSAGE, HTTP_STATUS.FORBIDDEN));
  }

  res.locals.crmOrganization = organization;
  res.locals.crmMembership = membership;
  res.locals.brandWorkspace = { organizationId: organization.id };
  next();
};

export const requireBrandWorker = (req: Request, res: Response, next: NextFunction) =>
  resolveRequestSubdomain(req)
    ? resolveBrandWorkspace(req, res, next)
    : requireBrandOwnerRole(req, res, next);

describeRouteHandler(requireBrandWorker, { kind: "role", roles: [UserRole.BRAND_OWNER] });
describeRouteHandler(resolveBrandWorkspace, { kind: "tenant" });

export const requirePlatformAccess = async (_req: Request, res: Response, next: NextFunction) => {
  const principal = requireAuthPrincipal(res);
  if (principal.role !== UserRole.ADMIN) {
    return next(new AppError("FORBIDDEN", FORBIDDEN_MESSAGE, HTTP_STATUS.FORBIDDEN));
  }

  const platformAccess = await platformAccessService.resolveAccess(principal.userId);
  if (!platformAccess.hasStaffAccess) {
    return next(new AppError("FORBIDDEN", FORBIDDEN_MESSAGE, HTTP_STATUS.FORBIDDEN));
  }

  res.locals.platformAccess = platformAccess;
  next();
};

describeRouteHandler(requirePlatformAccess, { kind: "platform-permission", acceptedKeys: [] });

export const getCrmMembership = (res: Response): MembershipWithRole => {
  const membership = res.locals.crmMembership as MembershipWithRole | undefined;
  if (!membership) throw new Error("reached without a resolved CRM membership");
  return membership;
};
