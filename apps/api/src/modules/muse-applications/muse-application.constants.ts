import { millisecondsInDay } from "date-fns/constants";

import type { Prisma } from "#generated/prisma/client.js";
import { MuseApplicationStatus } from "#generated/prisma/enums.js";

export const ACTIVE_MUSE_APPLICATION_STATUSES: readonly MuseApplicationStatus[] = [
  MuseApplicationStatus.PENDING_REVIEW,
  MuseApplicationStatus.UNDER_REVIEW,
  MuseApplicationStatus.MORE_INFO_REQUIRED,
];

export const TERMINAL_MUSE_APPLICATION_STATUSES: readonly MuseApplicationStatus[] = [
  MuseApplicationStatus.APPROVED,
  MuseApplicationStatus.REJECTED,
  MuseApplicationStatus.WITHDRAWN,
];

export const MUSE_REVIEW_TRANSITION = {
  START_REVIEW: {
    allowedFrom: [MuseApplicationStatus.PENDING_REVIEW],
    toStatus: MuseApplicationStatus.UNDER_REVIEW,
  },
  APPROVE: {
    allowedFrom: [MuseApplicationStatus.PENDING_REVIEW, MuseApplicationStatus.UNDER_REVIEW],
    toStatus: MuseApplicationStatus.APPROVED,
  },
  REJECT: {
    allowedFrom: ACTIVE_MUSE_APPLICATION_STATUSES,
    toStatus: MuseApplicationStatus.REJECTED,
  },
  REQUEST_INFO: {
    allowedFrom: [MuseApplicationStatus.PENDING_REVIEW, MuseApplicationStatus.UNDER_REVIEW],
    toStatus: MuseApplicationStatus.MORE_INFO_REQUIRED,
  },
  REOPEN: {
    allowedFrom: [MuseApplicationStatus.REJECTED],
    toStatus: MuseApplicationStatus.UNDER_REVIEW,
  },
} as const satisfies Record<
  string,
  { allowedFrom: readonly MuseApplicationStatus[]; toStatus: MuseApplicationStatus }
>;

export const MUSE_APPLICATION_WEB_PATH = "/muse/apply";

export const MUSE_REVIEW_LIST_DEFAULT_PAGE_SIZE = 20;
export const MUSE_REVIEW_LIST_MAX_PAGE_SIZE = 50;
export const MUSE_REVIEW_SEARCH_MAX_LENGTH = 100;

export const MUSE_APPLICATION_RETENTION_SWEEP_INTERVAL_MS = millisecondsInDay;
export const MUSE_APPLICATION_RETENTION_BATCH_SIZE = 50;
export const MUSE_APPLICATION_RETENTION_MAX_BATCHES_PER_SWEEP = 20;

export const MUSE_APPLICATION_SUBMIT_WINDOW_MS = millisecondsInDay;
export const MUSE_APPLICATION_SUBMIT_MAX_PER_WINDOW = 5;
export const MUSE_APPLICATION_SUBMIT_RATE_LIMIT_NAMESPACE = "muse-application-submit";

export const MUSE_APPLY_BLOCK_REASON = {
  STAFF_OR_BRAND_ACCOUNT: "STAFF_OR_BRAND_ACCOUNT",
  ALREADY_A_MUSE: "ALREADY_A_MUSE",
  ACTIVE_APPLICATION: "ACTIVE_APPLICATION",
  REAPPLY_COOLDOWN: "REAPPLY_COOLDOWN",
} as const;

export const ON_PLATFORM_BLANK_ANSWERS = {
  whyMuse: "",
  styleInterests: [] as string[],
  contentExperience: null,
  preferredChannel: null,
};

const REVIEW_ACTOR_SELECT = { id: true, name: true } as const satisfies Prisma.UserSelect;

export const REVIEW_APPLICANT_SUMMARY_SELECT = {
  id: true,
  name: true,
  handle: true,
  avatarUrl: true,
} as const satisfies Prisma.UserSelect;

export const REVIEW_ROW_SELECT = {
  id: true,
  status: true,
  method: true,
  submittedAt: true,
  socialPlatform: true,
  socialHandle: true,
  user: { select: REVIEW_APPLICANT_SUMMARY_SELECT },
  _count: { select: { images: true } },
} as const satisfies Prisma.MuseApplicationSelect;

export const REVIEW_NOTE_SELECT = {
  id: true,
  body: true,
  createdAt: true,
  author: { select: REVIEW_ACTOR_SELECT },
} as const satisfies Prisma.MuseApplicationNoteSelect;

export const REVIEW_DETAIL_INCLUDE = {
  user: {
    select: {
      ...REVIEW_APPLICANT_SUMMARY_SELECT,
      email: true,
      createdAt: true,
      emailVerified: true,
    },
  },
  images: { orderBy: { sortOrder: "asc" } },
  decidedBy: { select: REVIEW_ACTOR_SELECT },
  events: {
    orderBy: { createdAt: "asc" },
    include: { actor: { select: REVIEW_ACTOR_SELECT } },
  },
  notes: {
    orderBy: { createdAt: "desc" },
    select: REVIEW_NOTE_SELECT,
  },
} as const satisfies Prisma.MuseApplicationInclude;
