import { AccountStatus, BrandRole } from "#generated/prisma/enums.js";
import { brandRepository } from "#modules/brands/brand.repository.js";

import { brandComplianceErrors } from "./brand-compliance.errors.js";

export const requireOwnedBrandId = async (userId: string): Promise<string> => {
  const profile = await brandRepository.findByMemberUserId(userId);
  if (!profile) throw brandComplianceErrors.brandNotLinked();
  if (profile.membershipRole !== BrandRole.OWNER) throw brandComplianceErrors.ownerRequired();
  return profile.brand.id;
};

export const requireActiveOwnedBrandId = async (userId: string): Promise<string> => {
  const brandId = await requireOwnedBrandId(userId);
  const accountStatus = await brandRepository.findAccountStatus(brandId);
  if (accountStatus !== AccountStatus.ACTIVE) throw brandComplianceErrors.brandSuspended();
  return brandId;
};
