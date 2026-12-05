import type { ContentReportTarget } from "@outfiqe/types";

export const WEB_URL = import.meta.env.VITE_WEB_URL ?? "http://localhost:3000";

import type { ContentReport } from "../api/contentReportsSchemas";

export const TARGET_NOUN: Record<ContentReportTarget, string> = {
  CREATOR_LOOK: "drop",
  CREATOR_LOOK_COMMENT: "chime",
  OUTFIT_BUILD: "build",
  OUTFIT_BUILD_COMMENT: "build chime",
  OUTFIT_PHOTO: "build photo",
  PRODUCT: "product",
};

export const reportedAuthorLabel = ({ author }: NonNullable<ContentReport["target"]>): string =>
  author.handle ? `@${author.handle}` : author.name;

export const reportedContentHref = (
  target: NonNullable<ContentReport["target"]>,
): string | null => {
  if (target.productId) return `${WEB_URL}/product/${target.productId}`;
  if (target.outfitId) return `${WEB_URL}/builds/${target.outfitId}`;
  if (target.lookId) return `${WEB_URL}/creator/${target.author.handle}?look=${target.lookId}`;
  return null;
};
