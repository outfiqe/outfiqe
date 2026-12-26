import { brandRepository } from "#modules/brands/brand.repository.js";
import { userRepository } from "#modules/users/user.repository.js";

import { crmAccessErrors } from "../crm-access.errors.js";
import type { OrganizationListItem } from "../crm-access.types.js";
import { crmOwnershipTransferService } from "../ownership-transfer/ownership-transfer.service.js";
import { crmOrganizationRepository } from "./organization.repository.js";
import { crmOrganizationHandoffRepository } from "./organization-handoff.repository.js";

const REMOVE_STAFF_HEAD_ON_ACCEPT = true;

const loadOrganizationListItem = async (organizationId: string): Promise<OrganizationListItem> => {
  const organization = await crmOrganizationRepository.findOrganizationListItem(organizationId);
  if (!organization) throw crmAccessErrors.organizationNotFound();
  return organization;
};

export const crmOrganizationHandoffService = {
  async sendWorkspaceToBrandOwner(organizationId: string): Promise<OrganizationListItem> {
    const organization = await loadOrganizationListItem(organizationId);
    const { linkedBrandId, ownerHandoff, superAdminMembershipId } = organization;
    if (!linkedBrandId || !ownerHandoff || !superAdminMembershipId) {
      throw crmAccessErrors.ownerHandoffNotNeeded();
    }

    const brandOwnerUserId = await brandRepository.findOwnerUserId(linkedBrandId);
    const brandOwner = brandOwnerUserId ? await userRepository.findById(brandOwnerUserId) : null;
    if (!brandOwner) throw crmAccessErrors.brandHasNoOwner();

    const adminRoleId =
      await crmOrganizationHandoffRepository.findBuiltInAdminRoleId(organizationId);
    if (!adminRoleId) throw new Error("built-in Admin role was not found");

    const ownerMembership =
      await crmOrganizationHandoffRepository.activateOwnerAndRevokeLiveTransfers(
        organizationId,
        brandOwner.id,
        adminRoleId,
      );
    await crmOwnershipTransferService.createOwnershipTransfer(
      organization,
      superAdminMembershipId,
      ownerMembership.id,
      REMOVE_STAFF_HEAD_ON_ACCEPT,
    );

    return loadOrganizationListItem(organizationId);
  },
};
