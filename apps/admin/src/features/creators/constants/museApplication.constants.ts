import type {
  MuseApplicationMethodValue,
  MuseApplicationStatusValue,
} from "../api/creatorsSchemas";

export const ACTIVE_TAB = "ACTIVE";

export type MuseApplicationTab = typeof ACTIVE_TAB | MuseApplicationStatusValue;

export const MUSE_APPLICATION_TABS: readonly { value: MuseApplicationTab; label: string }[] = [
  { value: ACTIVE_TAB, label: "Active" },
  { value: "PENDING_REVIEW", label: "Pending review" },
  { value: "UNDER_REVIEW", label: "Under review" },
  { value: "MORE_INFO_REQUIRED", label: "More info required" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "WITHDRAWN", label: "Withdrawn" },
];

export const MUSE_APPLICATION_TAB_VALUES = MUSE_APPLICATION_TABS.map(({ value }) => value);

export const MUSE_APPLICATION_STATUS_LABEL: Record<MuseApplicationStatusValue, string> = {
  PENDING_REVIEW: "Pending review",
  UNDER_REVIEW: "Under review",
  MORE_INFO_REQUIRED: "More info required",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
};

export const MUSE_APPLICATION_STATUS_TONE: Record<
  MuseApplicationStatusValue,
  "neutral" | "positive" | "success" | "negative"
> = {
  PENDING_REVIEW: "neutral",
  UNDER_REVIEW: "positive",
  MORE_INFO_REQUIRED: "neutral",
  APPROVED: "success",
  REJECTED: "negative",
  WITHDRAWN: "neutral",
};

export const MUSE_APPLICATION_METHOD_LABEL: Record<MuseApplicationMethodValue, string> = {
  SOCIAL_PROFILE: "Social profile",
  OUTFIT_PHOTOS: "Outfit photos",
  ON_PLATFORM: "Outfiqe profile",
};

export const MUSE_EMPTY_TAB_MESSAGE: Record<MuseApplicationTab, string> = {
  ACTIVE: "No applications are waiting for a decision.",
  PENDING_REVIEW: "No applications are waiting to be picked up.",
  UNDER_REVIEW: "No applications are being reviewed right now.",
  MORE_INFO_REQUIRED: "No applicant is being asked for more information.",
  APPROVED: "No approved applications yet.",
  REJECTED: "No rejected applications.",
  WITHDRAWN: "No withdrawn applications.",
};

export const MUSE_REVIEW_ACTION = {
  START_REVIEW: "START_REVIEW",
  APPROVE: "APPROVE",
  REJECT: "REJECT",
  REQUEST_INFO: "REQUEST_INFO",
  REOPEN: "REOPEN",
} as const;

export type MuseReviewAction = (typeof MUSE_REVIEW_ACTION)[keyof typeof MUSE_REVIEW_ACTION];

export const MUSE_REVIEW_ACTIONS_BY_STATUS: Record<
  MuseApplicationStatusValue,
  readonly MuseReviewAction[]
> = {
  PENDING_REVIEW: [
    MUSE_REVIEW_ACTION.START_REVIEW,
    MUSE_REVIEW_ACTION.APPROVE,
    MUSE_REVIEW_ACTION.REJECT,
    MUSE_REVIEW_ACTION.REQUEST_INFO,
  ],
  UNDER_REVIEW: [
    MUSE_REVIEW_ACTION.APPROVE,
    MUSE_REVIEW_ACTION.REJECT,
    MUSE_REVIEW_ACTION.REQUEST_INFO,
  ],
  MORE_INFO_REQUIRED: [MUSE_REVIEW_ACTION.REJECT],
  APPROVED: [],
  REJECTED: [MUSE_REVIEW_ACTION.REOPEN],
  WITHDRAWN: [],
};

export const MUSE_REVIEW_ACTION_LABEL: Record<MuseReviewAction, string> = {
  START_REVIEW: "Start review",
  APPROVE: "Approve",
  REJECT: "Reject",
  REQUEST_INFO: "Request more info",
  REOPEN: "Reopen application",
};

export const MUSE_REVIEW_ACTION_SUCCESS_MESSAGE: Record<MuseReviewAction, string> = {
  START_REVIEW: "Review started.",
  APPROVE: "Muse approved.",
  REJECT: "Application rejected.",
  REQUEST_INFO: "Asked the applicant for more information.",
  REOPEN: "Application reopened.",
};

export const MUSE_API_ERROR_CODE = {
  APPLICATION_ALREADY_DECIDED: "APPLICATION_ALREADY_DECIDED",
  INVALID_STATUS_TRANSITION: "INVALID_STATUS_TRANSITION",
} as const;

export const MUSE_CONFLICT_MESSAGE = "Someone else already updated this application.";

export const SEARCH_DEBOUNCE_MS = 300;
export const SEARCH_MAX_LENGTH = 100;
export const SKELETON_ROW_COUNT = 6;
export const NOTHING = 0;
export const SEARCH_QUERY_KEY = "q";
export const STATUS_QUERY_KEY = "status";
