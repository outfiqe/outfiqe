import { millisecondsInDay } from "date-fns/constants";

import { RETURN_WINDOW_MS } from "#constants/settlement.constants.js";
import { BrandVerificationStatus } from "#generated/prisma/enums.js";
import { isUniqueConstraintError } from "#lib/prisma.utils.js";
import { brandPayoutRepository } from "#modules/brand-payouts/brand-payout.repository.js";
import { toPlatformCommissionRuleView } from "#modules/brand-payouts/brand-payout.utils.js";
import { acceptanceRepository } from "#modules/policies/acceptance.repository.js";

import { ACCEPTANCE_HISTORY_LIMIT } from "./brand-compliance.constants.js";
import { brandComplianceErrors } from "./brand-compliance.errors.js";
import { requireActiveOwnedBrandId, requireOwnedBrandId } from "./brand-compliance.guards.js";
import { brandComplianceRepository } from "./brand-compliance.repository.js";
import type { SaveVerificationBody } from "./brand-compliance.schemas.js";
import type {
  BrandComplianceOverview,
  VerificationDetails,
  VerificationRecord,
} from "./brand-compliance.types.js";
import { changesLockedDetails, toVerificationDetails } from "./brand-compliance.utils.js";
import { describeBrandStanding } from "./brand-standing.service.js";
import { sellingHoldService } from "./selling-hold.service.js";
import { verificationDocumentRepository } from "./verification-document.repository.js";

const createVerification = async (brandId: string, details: VerificationDetails): Promise<void> => {
  try {
    await brandComplianceRepository.createVerification(brandId, details);
  } catch (error) {
    if (isUniqueConstraintError(error)) throw brandComplianceErrors.verificationChanged();
    throw error;
  }
};

const updateVerification = async (
  brandId: string,
  existing: VerificationRecord,
  details: VerificationDetails,
): Promise<void> => {
  const isVerified = existing.status === BrandVerificationStatus.VERIFIED;
  if (isVerified && changesLockedDetails(existing, details)) {
    throw brandComplianceErrors.verifiedDetailsLocked();
  }
  const wasApplied = isVerified
    ? await brandComplianceRepository.updateVerifiedContacts(brandId, details)
    : await brandComplianceRepository.resubmitVerification(brandId, details);
  if (!wasApplied) throw brandComplianceErrors.verificationChanged();
};

export const brandComplianceService = {
  async getOverview(userId: string): Promise<BrandComplianceOverview> {
    const brandId = await requireOwnedBrandId(userId);
    const brand = await brandComplianceRepository.findBrand(brandId);
    if (!brand) throw brandComplianceErrors.brandNotFound();

    const now = new Date();
    const [verification, documents, history, activeRule, exemptions] = await Promise.all([
      brandComplianceRepository.findVerification(brandId),
      verificationDocumentRepository.listActive(brandId),
      acceptanceRepository.listForBrand(brandId, ACCEPTANCE_HISTORY_LIMIT),
      brandPayoutRepository.findActiveRuleWithTiers(),
      brandPayoutRepository.listUnexpiredExemptions(brandId, now),
    ]);
    const { pendingSellerAgreement, outstandingRequirements, selling } =
      await describeBrandStanding(brand, verification?.status ?? null);

    return {
      brand: { id: brand.id, name: brand.name },
      account: {
        status: brand.accountStatus,
        suspendedAt: brand.suspendedAt,
        suspensionReason: brand.suspensionReason,
        suspensionExpiresAt: brand.suspensionExpiresAt,
      },
      verification,
      documents,
      agreement: { pendingDocument: pendingSellerAgreement, history },
      commission: {
        rule: activeRule ? toPlatformCommissionRuleView(activeRule) : null,
        exemptions: exemptions.map(({ id, startsAt, endsAt }) => ({
          id,
          startsAt,
          endsAt,
          isActive: startsAt.getTime() <= now.getTime(),
        })),
      },
      settlement: { holdDays: RETURN_WINDOW_MS / millisecondsInDay },
      selling,
      outstandingRequirements,
    };
  },

  async saveVerification(
    userId: string,
    body: SaveVerificationBody,
  ): Promise<BrandComplianceOverview> {
    const brandId = await requireActiveOwnedBrandId(userId);
    const details = toVerificationDetails(body);
    const existing = await brandComplianceRepository.findVerification(brandId);

    if (existing) await updateVerification(brandId, existing, details);
    else await createVerification(brandId, details);

    await sellingHoldService.refresh(brandId);
    return this.getOverview(userId);
  },
};
