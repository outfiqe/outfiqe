import { prisma } from "#db/prisma.js";
import { BrandActivityAction } from "#generated/prisma/enums.js";
import { requireBrandOwnership } from "#lib/brand-guard.utils.js";
import { isUniqueConstraintError, uniqueConstraintTargetIncludes } from "#lib/prisma.utils.js";
import { BRAND_ACTIVITY_TARGET_TYPE } from "#modules/brand-activity/brand-activity.constants.js";
import { brandActivityRepository } from "#modules/brand-activity/brand-activity.repository.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";
import { LINKED_BRAND_UNIQUE_TARGET } from "#modules/crm-access/crm-access.constants.js";
import type { OrganizationRecord } from "#modules/crm-access/crm-access.types.js";
import { crmInviteService } from "#modules/crm-access/invites/invite.service.js";
import { crmOrganizationRepository } from "#modules/crm-access/organizations/organization.repository.js";
import { crmOrganizationService } from "#modules/crm-access/organizations/organization.service.js";
import { crmBillingService } from "#modules/crm-billing/crm-billing.service.js";

import { brandErrors } from "./brand.errors.js";
import { brandRepository } from "./brand.repository.js";
import type { BrandWorkspace } from "./brand.types.js";

const toBrandWorkspace = async (organization: OrganizationRecord): Promise<BrandWorkspace> => {
  const [seats, advancedFeaturesEnabled] = await Promise.all([
    crmInviteService.getSeatUsage(organization),
    crmBillingService.resolveAdvancedFeaturesForOrganization(organization),
  ]);
  const { id, name, subdomain } = organization;
  return { id, name, subdomain, seats, advancedFeaturesEnabled };
};

const rethrowAsWorkspaceCreateError = (err: unknown): never => {
  if (uniqueConstraintTargetIncludes(err, LINKED_BRAND_UNIQUE_TARGET)) {
    throw brandErrors.workspaceExists();
  }
  if (isUniqueConstraintError(err)) throw brandErrors.workspaceSubdomainTaken();
  throw err;
};

export const brandWorkspaceService = {
  async getMyWorkspace(actor: BrandActor): Promise<BrandWorkspace | null> {
    const brandId = await requireBrandOwnership(actor);

    const organization = await crmOrganizationRepository.findOrganizationByLinkedBrandId(brandId);
    return organization ? toBrandWorkspace(organization) : null;
  },

  async createMyWorkspace(actor: BrandActor): Promise<BrandWorkspace> {
    const { userId } = actor;
    const brandId = await requireBrandOwnership(actor);

    const existingWorkspace =
      await crmOrganizationRepository.findOrganizationByLinkedBrandId(brandId);
    if (existingWorkspace) throw brandErrors.workspaceExists();

    const brand = await brandRepository.findById(brandId);
    if (!brand) throw brandErrors.brandNotFound();

    const subdomain = await crmOrganizationService.generateUniqueSubdomain(brand.name);

    let organization: OrganizationRecord;
    try {
      organization = await prisma.$transaction(async (tx) => {
        const created = await crmOrganizationRepository.createOrganizationWithClient(tx, {
          name: brand.name,
          subdomain,
          superAdminUserId: userId,
          linkedBrandId: brandId,
          startsTrial: false,
        });
        await brandActivityRepository.insert(tx, {
          brandId,
          actor,
          action: BrandActivityAction.WORKSPACE_CREATED,
          target: { type: BRAND_ACTIVITY_TARGET_TYPE.WORKSPACE, id: created.organization.id },
        });
        return created.organization;
      });
    } catch (err) {
      return rethrowAsWorkspaceCreateError(err);
    }

    return toBrandWorkspace(organization);
  },
};
