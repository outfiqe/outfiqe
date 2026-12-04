import { type BrandVerificationStatus, PolicyDocumentType } from "#generated/prisma/enums.js";
import { acceptanceRepository } from "#modules/policies/acceptance.repository.js";
import { POLICY_AUDIENCE } from "#modules/policies/policy.constants.js";
import { policyRepository } from "#modules/policies/policy.repository.js";
import type { PendingDocument } from "#modules/policies/policy.types.js";
import { resolveDocumentRequirements, toPendingDocument } from "#modules/policies/policy.utils.js";

import type { BrandStanding, ComplianceBrand } from "./brand-compliance.types.js";
import { listOutstandingRequirements, listSellingBlockers } from "./brand-compliance.utils.js";
import { sellingHoldService } from "./selling-hold.service.js";

const findPendingSellerAgreement = async (brandId: string): Promise<PendingDocument | null> => {
  const publishedVersions = await policyRepository.listPublishedSummaries([
    PolicyDocumentType.SELLER_AGREEMENT,
  ]);
  const requirement = resolveDocumentRequirements(
    [POLICY_AUDIENCE.BRAND],
    publishedVersions,
    new Date(),
  ).find(({ isInForce }) => isInForce);
  if (!requirement) return null;

  const isAccepted = await acceptanceRepository.hasBrandAcceptance(
    brandId,
    requirement.satisfyingVersionIds,
  );
  return isAccepted ? null : toPendingDocument(requirement);
};

export const describeBrandStanding = async (
  brand: ComplianceBrand,
  verificationStatus: BrandVerificationStatus | null,
): Promise<BrandStanding> => {
  const [pendingSellerAgreement, isEnforced] = await Promise.all([
    findPendingSellerAgreement(brand.id),
    sellingHoldService.isEnforced(),
  ]);
  const blockers = listSellingBlockers(brand);

  return {
    pendingSellerAgreement,
    outstandingRequirements: listOutstandingRequirements(
      verificationStatus,
      pendingSellerAgreement !== null,
    ),
    selling: {
      isEnforced,
      isHeld: brand.sellingHeldAt !== null,
      canSell: blockers.length === 0,
      blockers,
    },
  };
};
