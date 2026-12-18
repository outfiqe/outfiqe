import {
  type BrandTagReview,
  type RejectTagInput,
  TAG_REJECTION_REASON,
  TAG_REVIEW_STATUS,
  type TagRejectionReason,
} from "../api/brandTagReviewsSchemas";
import { TAG_APPROVAL_SOURCE_LABEL } from "../constants/brandTagReviews.constants";

export const describeApprovalSource = ({ approvalSource }: BrandTagReview): string | null =>
  approvalSource ? TAG_APPROVAL_SOURCE_LABEL[approvalSource] : null;

export const describeTaggedProduct = ({ product, sizeWorn }: BrandTagReview): string =>
  sizeWorn ? `${product.name} · size ${sizeWorn}` : product.name;

export const isRejectionNoteRequired = (reason: TagRejectionReason): boolean =>
  reason === TAG_REJECTION_REASON.OTHER;

export const buildRejectTagInput = (
  reason: TagRejectionReason,
  note: string,
): RejectTagInput | null => {
  const trimmedNote = note.trim();
  if (isRejectionNoteRequired(reason) && trimmedNote.length === 0) return null;
  return trimmedNote.length > 0 ? { reason, note: trimmedNote } : { reason };
};

export const isLiveTag = ({ reviewStatus }: BrandTagReview): boolean =>
  reviewStatus === TAG_REVIEW_STATUS.APPROVED;
