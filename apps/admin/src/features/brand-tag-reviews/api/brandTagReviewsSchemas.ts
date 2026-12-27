import { z } from "zod";

export const TAG_REVIEW_STATUS = {
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
} as const;
export const tagReviewStatusSchema = z.enum(TAG_REVIEW_STATUS);
export type TagReviewStatus = z.infer<typeof tagReviewStatusSchema>;

export const TAG_REJECTION_REASON = {
  NOT_OUR_PRODUCT: "NOT_OUR_PRODUCT",
  COUNTERFEIT_SUSPECTED: "COUNTERFEIT_SUSPECTED",
  MISREPRESENTS_PRODUCT: "MISREPRESENTS_PRODUCT",
  POLICY_VIOLATION: "POLICY_VIOLATION",
  OTHER: "OTHER",
} as const;
export const tagRejectionReasonSchema = z.enum(TAG_REJECTION_REASON);
export type TagRejectionReason = z.infer<typeof tagRejectionReasonSchema>;

export const TAG_APPROVAL_SOURCE = {
  BRAND: "BRAND",
  POLICY_OPEN: "POLICY_OPEN",
  TRUSTED_CREATOR: "TRUSTED_CREATOR",
  VERIFIED_BUYER: "VERIFIED_BUYER",
  SLA: "SLA",
  GRANDFATHERED: "GRANDFATHERED",
} as const;
export const tagApprovalSourceSchema = z.enum(TAG_APPROVAL_SOURCE);

export const TAG_AUTHOR_KIND = {
  MEMBER: "MEMBER",
  MUSE: "MUSE",
} as const;
export const tagAuthorKindSchema = z.enum(TAG_AUTHOR_KIND);
export type TagAuthorKind = z.infer<typeof tagAuthorKindSchema>;

export const brandTagReviewSchema = z.object({
  id: z.string(),
  lookId: z.string(),
  lookImageUrl: z.string(),
  submittedAt: z.string(),
  reviewedAt: z.string().nullable(),
  reviewStatus: tagReviewStatusSchema,
  approvalSource: tagApprovalSourceSchema.nullable(),
  rejectionReason: tagRejectionReasonSchema.nullable(),
  rejectionNote: z.string().nullable(),
  taggedAs: tagAuthorKindSchema,
  sizeWorn: z.string().nullable(),
  isVerifiedBuyer: z.boolean(),
  isTrustedCreator: z.boolean(),
  creator: z.object({ id: z.string(), name: z.string(), handle: z.string() }),
  product: z.object({ id: z.string(), name: z.string() }),
});
export type BrandTagReview = z.infer<typeof brandTagReviewSchema>;

export const brandTagReviewsPageSchema = z.object({
  items: z.array(brandTagReviewSchema),
  nextCursor: z.string().nullable(),
});
export type BrandTagReviewsPage = z.infer<typeof brandTagReviewsPageSchema>;

export const tagReviewPendingCountSchema = z.object({
  pendingCount: z.number(),
  pendingByTaggedAs: z.object({ MEMBER: z.number(), MUSE: z.number() }),
});
export type TagReviewPendingCount = z.infer<typeof tagReviewPendingCountSchema>;

export type RejectTagInput = {
  reason: TagRejectionReason;
  note?: string;
};
