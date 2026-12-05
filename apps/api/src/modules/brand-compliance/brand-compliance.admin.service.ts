import { BrandVerificationStatus, PolicyDocumentType } from "#generated/prisma/enums.js";
import { policyRepository } from "#modules/policies/policy.repository.js";

import { brandComplianceErrors } from "./brand-compliance.errors.js";
import { brandComplianceRepository } from "./brand-compliance.repository.js";
import type { ListVerificationsQuery } from "./brand-compliance.schemas.js";
import type {
  ComplianceBrand,
  SellingEnforcementReadiness,
  VerificationPage,
  VerificationReviewDetail,
} from "./brand-compliance.types.js";
import { describeBrandStanding } from "./brand-standing.service.js";
import { sellingHoldService } from "./selling-hold.service.js";
import { verificationDocumentRepository } from "./verification-document.repository.js";
import { verificationReviewNotifications } from "./verification-review.notifications.js";

type ReviewRequest = { brandId: string; submittedAt: string; reviewerUserId: string };

const requireBrand = async (brandId: string): Promise<ComplianceBrand> => {
  const brand = await brandComplianceRepository.findBrand(brandId);
  if (!brand) throw brandComplianceErrors.brandNotFound();
  return brand;
};

const requireAppliedReview = async (brandId: string, wasApplied: boolean): Promise<void> => {
  if (wasApplied) return;
  const verification = await brandComplianceRepository.findVerification(brandId);
  if (!verification) throw brandComplianceErrors.verificationNotFound();
  throw brandComplianceErrors.verificationChanged();
};

const isSellerAgreementPublished = async (): Promise<boolean> => {
  const publishedVersions = await policyRepository.listPublishedSummaries([
    PolicyDocumentType.SELLER_AGREEMENT,
  ]);
  return publishedVersions.length > 0;
};

const getEnforcementReadiness = async (): Promise<SellingEnforcementReadiness> => {
  const [isEnforced, isPublished, clearedBrandWhere] = await Promise.all([
    sellingHoldService.isEnforced(),
    isSellerAgreementPublished(),
    sellingHoldService.buildClearedBrandWhere(),
  ]);
  const { activeCount, notClearedCount, heldCount } =
    await brandComplianceRepository.countActiveBrands(clearedBrandWhere);

  return {
    isEnforced,
    isSellerAgreementPublished: isPublished,
    activeBrandCount: activeCount,
    activeBrandsNotMeetingRequirementsCount: notClearedCount,
    heldActiveBrandCount: heldCount,
  };
};

export const brandComplianceAdminService = {
  getEnforcementReadiness,

  listVerifications(query: ListVerificationsQuery): Promise<VerificationPage> {
    return brandComplianceRepository.listBrandVerifications(query);
  },

  async getDetail(brandId: string): Promise<VerificationReviewDetail> {
    const brand = await requireBrand(brandId);
    const [verification, documents] = await Promise.all([
      brandComplianceRepository.findReviewedVerification(brandId),
      verificationDocumentRepository.listActive(brandId),
    ]);
    const standing = await describeBrandStanding(brand, verification?.status ?? null);
    return { brand, verification, documents, ...standing };
  },

  async approve({
    brandId,
    submittedAt,
    reviewerUserId,
    note,
  }: ReviewRequest & { note: string }): Promise<ComplianceBrand> {
    const brand = await requireBrand(brandId);
    const wasApplied = await brandComplianceRepository.decideSubmittedVerification(
      brandId,
      new Date(submittedAt),
      {
        status: BrandVerificationStatus.VERIFIED,
        reviewedById: reviewerUserId,
        rejectionReason: null,
        approvalNote: note,
      },
    );
    await requireAppliedReview(brandId, wasApplied);
    await sellingHoldService.refresh(brandId);
    await verificationReviewNotifications.approved(brandId, brand.name);
    return brand;
  },

  async reject({
    brandId,
    submittedAt,
    reviewerUserId,
    reason,
  }: ReviewRequest & { reason: string }): Promise<ComplianceBrand> {
    const brand = await requireBrand(brandId);
    const wasApplied = await brandComplianceRepository.decideSubmittedVerification(
      brandId,
      new Date(submittedAt),
      {
        status: BrandVerificationStatus.REJECTED,
        reviewedById: reviewerUserId,
        rejectionReason: reason,
        approvalNote: null,
      },
    );
    await requireAppliedReview(brandId, wasApplied);
    await sellingHoldService.refresh(brandId);
    await verificationReviewNotifications.rejected(brandId, brand.name, reason);
    return brand;
  },

  async reopen(brandId: string): Promise<ComplianceBrand> {
    const brand = await requireBrand(brandId);
    await requireAppliedReview(brandId, await brandComplianceRepository.reopenVerified(brandId));
    await sellingHoldService.refresh(brandId);
    return brand;
  },

  async setEnforcement(
    enforced: boolean,
    updatedById: string,
  ): Promise<SellingEnforcementReadiness> {
    if (enforced && !(await isSellerAgreementPublished())) {
      throw brandComplianceErrors.sellerAgreementNotPublished();
    }
    await sellingHoldService.setEnforced(enforced, updatedById);
    return getEnforcementReadiness();
  },
};
