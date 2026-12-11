import { ANONYMOUS_REVIEWER_NAME } from "#constants/person-visibility.constants.js";
import { isPubliclyVisiblePerson } from "#lib/person-visibility.utils.js";
import { toResponsiveImage } from "#lib/responsive-image.utils.js";

import type {
  ProductReviewRecord,
  ProductReviewRow,
  ReviewAuthor,
} from "./product-review.types.js";

const ANONYMOUS_AUTHOR: ReviewAuthor = {
  id: null,
  name: ANONYMOUS_REVIEWER_NAME,
  handle: null,
  avatarUrl: null,
};

export const toReviewRecord = (
  {
    id,
    productId,
    rating,
    title,
    body,
    helpfulCount,
    createdAt,
    updatedAt,
    user,
    images,
  }: ProductReviewRow,
  votedReviewIds: ReadonlySet<string>,
  viewerId: string | undefined,
): ProductReviewRecord => {
  const isAuthorShown = user.id === viewerId || isPubliclyVisiblePerson(user);
  const { id: authorId, name, handle, avatarUrl } = user;
  return {
    id,
    productId,
    rating,
    title,
    body,
    helpfulCount,
    createdAt,
    updatedAt,
    author: isAuthorShown ? { id: authorId, name, handle, avatarUrl } : ANONYMOUS_AUTHOR,
    images: isAuthorShown
      ? images.map((image) => toResponsiveImage(image.url, image.imageAsset))
      : [],
    hasVotedHelpful: votedReviewIds.has(id),
  };
};
