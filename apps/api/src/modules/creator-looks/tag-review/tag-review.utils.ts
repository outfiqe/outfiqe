import {
  BrandMemberTagAccess,
  BrandTagReviewPolicy,
  TagApprovalSource,
  TagAuthorKind,
  TagReviewStatus,
} from "#generated/prisma/enums.js";

export type ResolvedTagReviewStatus = {
  reviewStatus: TagReviewStatus;
  approvalSource: TagApprovalSource | null;
};

type ResolveTagReviewStatusInput = {
  featureEnabled: boolean;
  brandPolicy: BrandTagReviewPolicy;
  autoApproveVerifiedBuyers: boolean;
  isVerifiedBuyer: boolean;
  isTrustedCreator: boolean;
  authorKind: TagAuthorKind;
  memberTagAccess: BrandMemberTagAccess;
};

const PENDING_BRAND_REVIEW: ResolvedTagReviewStatus = {
  reviewStatus: TagReviewStatus.PENDING,
  approvalSource: null,
};

const approvedFrom = (approvalSource: TagApprovalSource): ResolvedTagReviewStatus => ({
  reviewStatus: TagReviewStatus.APPROVED,
  approvalSource,
});

export const resolveTagReviewStatus = ({
  featureEnabled,
  brandPolicy,
  autoApproveVerifiedBuyers,
  isVerifiedBuyer,
  isTrustedCreator,
  authorKind,
  memberTagAccess,
}: ResolveTagReviewStatusInput): ResolvedTagReviewStatus => {
  const needsBrandApprovalOfMember =
    authorKind === TagAuthorKind.MEMBER &&
    memberTagAccess === BrandMemberTagAccess.APPROVAL_REQUIRED;
  if (needsBrandApprovalOfMember) return PENDING_BRAND_REVIEW;

  if (!featureEnabled) return approvedFrom(TagApprovalSource.POLICY_OPEN);

  if (isVerifiedBuyer && autoApproveVerifiedBuyers) {
    return approvedFrom(TagApprovalSource.VERIFIED_BUYER);
  }
  if (brandPolicy === BrandTagReviewPolicy.OPEN) {
    return approvedFrom(TagApprovalSource.POLICY_OPEN);
  }
  if (brandPolicy === BrandTagReviewPolicy.TRUSTED_ONLY && isTrustedCreator) {
    return approvedFrom(TagApprovalSource.TRUSTED_CREATOR);
  }

  return PENDING_BRAND_REVIEW;
};
