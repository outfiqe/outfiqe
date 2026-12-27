import {
  MS_PER_DAY,
  MS_PER_HOUR,
  MS_PER_MINUTE,
  MUSE_REOPEN_WINDOW_DAYS,
  MUSE_SOCIAL_PLATFORM_LABELS,
  MUSE_STYLE_INTERESTS,
} from "@outfiqe/utils";

import type {
  MuseApplicationDetail,
  MuseApplicationEvent,
  MuseApplicationRow,
} from "../api/creatorsSchemas";
import {
  ACTIVE_TAB,
  MUSE_APPLICATION_STATUS_DESCRIPTION,
  MUSE_REVIEW_ACTION,
  MUSE_REVIEW_ACTIONS_BY_STATUS,
  type MuseApplicationTab,
  type MuseReviewAction,
} from "../constants/museApplication.constants";

const JUST_NOW_LABEL = "Just now";
const ONE_UNIT = 1;
const LEADING_AT_SIGN_REGEX = /^@/;

export const toStatusFilter = (tab: MuseApplicationTab) => (tab === ACTIVE_TAB ? undefined : tab);

export const isReopenWindowOpen = (
  { decidedAt }: Pick<MuseApplicationDetail, "decidedAt">,
  now: Date,
): boolean => {
  if (decidedAt === null) return false;
  return now.getTime() - new Date(decidedAt).getTime() <= MUSE_REOPEN_WINDOW_DAYS * MS_PER_DAY;
};

export const getAvailableReviewActions = (
  detail: Pick<MuseApplicationDetail, "status" | "decidedAt">,
  now: Date,
): readonly MuseReviewAction[] =>
  MUSE_REVIEW_ACTIONS_BY_STATUS[detail.status].filter(
    (action) => action !== MUSE_REVIEW_ACTION.REOPEN || isReopenWindowOpen(detail, now),
  );

export const toRelativeTime = (isoDate: string, now: Date): string => {
  const elapsedMs = Math.max(now.getTime() - new Date(isoDate).getTime(), 0);
  if (elapsedMs < MS_PER_MINUTE) return JUST_NOW_LABEL;
  if (elapsedMs < MS_PER_HOUR) return `${Math.floor(elapsedMs / MS_PER_MINUTE)}m ago`;
  if (elapsedMs < MS_PER_DAY) return `${Math.floor(elapsedMs / MS_PER_HOUR)}h ago`;
  const elapsedDays = Math.max(Math.floor(elapsedMs / MS_PER_DAY), ONE_UNIT);
  return `${elapsedDays}d ago`;
};

export const toSocialLabel = ({
  socialPlatform,
  socialHandle,
}: Pick<MuseApplicationRow, "socialPlatform" | "socialHandle">): string | null => {
  if (socialPlatform === null || socialHandle === null) return null;
  return `${MUSE_SOCIAL_PLATFORM_LABELS[socialPlatform]} @${socialHandle.replace(LEADING_AT_SIGN_REGEX, "")}`;
};

export const toPhotoCountLabel = (photoCount: number): string =>
  `${photoCount} ${photoCount === ONE_UNIT ? "photo" : "photos"}`;

const SECURE_PROTOCOL = "https:";

export const isSecureUrl = (url: string): boolean => {
  try {
    return new URL(url).protocol === SECURE_PROTOCOL;
  } catch {
    return false;
  }
};

export const toHistoryEventLabel = ({
  fromStatus,
  toStatus,
}: Pick<MuseApplicationEvent, "fromStatus" | "toStatus">): string =>
  fromStatus === null
    ? MUSE_APPLICATION_STATUS_DESCRIPTION[toStatus].label
    : `${MUSE_APPLICATION_STATUS_DESCRIPTION[fromStatus].label} → ${MUSE_APPLICATION_STATUS_DESCRIPTION[toStatus].label}`;

export const toStyleInterestLabel = (styleInterestValue: string): string =>
  MUSE_STYLE_INTERESTS.find(({ value }) => value === styleInterestValue)?.label ??
  styleInterestValue;

export const hasDecisionDetails = ({
  decidedAt,
  decisionReason,
  moreInfoRequest,
  reapplyAllowedAt,
}: MuseApplicationDetail): boolean =>
  [decidedAt, decisionReason, moreInfoRequest, reapplyAllowedAt].some((value) => value !== null);
