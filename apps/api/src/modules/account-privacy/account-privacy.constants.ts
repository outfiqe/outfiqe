import type { AccountClosureBlocker } from "@outfiqe/types";
import { millisecondsInDay, millisecondsInHour, millisecondsInMinute } from "date-fns/constants";

import {
  AccountStatus,
  ConversationType,
  FulfilmentStatus,
  OutfitOfferStatus,
} from "#generated/prisma/enums.js";

export const DATA_EXPORT_COLLECTION_LIMIT = 1_000;
export const DATA_EXPORT_CONVERSATION_LIMIT = 200;
export const DATA_EXPORT_MESSAGES_PER_CONVERSATION_LIMIT = 500;
export const DATA_EXPORT_CONVERSATION_TYPES: ConversationType[] = [
  ConversationType.DIRECT,
  ConversationType.GROUP,
];
export const DATA_EXPORT_OUTFIT_CARD_DESCRIPTION = "Shared a build";
export const DATA_EXPORT_UNKNOWN_EVENT_DESCRIPTION = "Chat event";

export const DATA_EXPORT_RATE_LIMIT_MAX_REQUESTS = 5;
export const CLOSURE_REQUEST_RATE_LIMIT_MAX_REQUESTS = 10;

export const CLOSURE_REASON_MAX_LENGTH = 1_000;
export const CLOSURE_NOTE_MAX_LENGTH = 1_000;

export const DEFAULT_CLOSURE_PAGE_SIZE = 20;
export const MAX_CLOSURE_PAGE_SIZE = 50;

export const CLOSURE_AUDIT_TARGET_TYPE = "account-closure-request";

export const REOPEN_PATH = "/reopen-account";
export const LOGIN_PATH = "/login";
export const PRIVACY_SETTINGS_PATH = "/settings/privacy";
export const CLOSURE_EMAIL_DATE_FORMAT = "d MMMM yyyy";
export const CLOSURE_EMAIL_TIME_ZONE = "Asia/Kathmandu";
export const MIN_REOPEN_TOKEN_LIFETIME_SECONDS = 1;
export const REOPEN_IP_RATE_LIMIT_WINDOW_MS = 15 * millisecondsInMinute;
export const REOPEN_IP_RATE_LIMIT_MAX_REQUESTS = 10;
export const REOPEN_TOKEN_MAX_LENGTH = 2_000;

export const CLOSURE_PASSWORD_MAX_LENGTH = 128;

export const CLOSURE_CODE_LENGTH = 6;
export const CLOSURE_CODE_TTL_SECONDS = 10 * 60;
export const CLOSURE_CODE_MAX_ATTEMPTS = 5;
export const CLOSURE_CODE_RESEND_COOLDOWN_SECONDS = 60;
export const CLOSURE_CODE_REQUEST_RATE_LIMIT_MAX_REQUESTS = 5;
export const CLOSURE_CODE_IP_RATE_LIMIT_WINDOW_MS = 15 * millisecondsInMinute;
export const CLOSURE_CODE_IP_RATE_LIMIT_MAX_REQUESTS = 10;

export const CLOSURE_FORFEIT_VOID_REASON = "Forfeited by the holder at account closure.";
export const CLOSURE_FORFEIT_AUDIT_EVENT = "account_closure.balance_forfeited";

export const CLOSURE_BLOCKERS = [
  "OPEN_ORDERS",
  "RECENT_DELIVERIES",
  "UNSETTLED_REFUNDS",
  "OPEN_DELIVERY_DISPUTES",
  "OPEN_OUTFIT_OFFERS",
  "EARNINGS_PENDING",
  "WITHDRAWAL_IN_PROGRESS",
  "BALANCE_TO_WITHDRAW",
  "ACTIVE_DELIVERY_TASKS",
  "BANK_ACCOUNT_NEEDED",
  "BRAND_ORDERS_OPEN",
  "BRAND_EARNINGS_PENDING",
  "BRAND_BALANCE_TO_WITHDRAW",
  "BRAND_WITHDRAWAL_IN_PROGRESS",
] as const satisfies readonly AccountClosureBlocker[];

const COMMISSION_SWEPT_BLOCKERS: AccountClosureBlocker[] = [
  "EARNINGS_PENDING",
  "BALANCE_TO_WITHDRAW",
  "BANK_ACCOUNT_NEEDED",
];

export const ERASURE_BLOCKING_CLOSURE_BLOCKERS: AccountClosureBlocker[] = CLOSURE_BLOCKERS.filter(
  (blocker) => !COMMISSION_SWEPT_BLOCKERS.includes(blocker),
);

export const OPEN_ORDER_STATUSES: FulfilmentStatus[] = [
  FulfilmentStatus.PLACED,
  FulfilmentStatus.PACKED,
  FulfilmentStatus.SHIPPED,
];

export const OPEN_OUTFIT_OFFER_STATUSES: OutfitOfferStatus[] = [
  OutfitOfferStatus.AWAITING_RESPONSE,
  OutfitOfferStatus.ACCEPTED,
  OutfitOfferStatus.POSTED,
];

export const ERASURE_SWEEP_INTERVAL_MS = 15 * millisecondsInMinute;
export const ERASURE_SWEEP_BATCH_SIZE = 25;
export const ERASURE_MAX_STEP_ATTEMPTS = 5;
export const ERASURE_RETRY_BASE_DELAY_MS = millisecondsInMinute;
export const ERASURE_RETRY_MAX_DELAY_MS = millisecondsInHour;
export const ERASURE_ERROR_MAX_LENGTH = 500;
export const FILE_DELETION_BATCH_SIZE = 200;
export const ERASURE_CONTENT_BATCH_SIZE = 100;
export const ERASED_COMMENT_PLACEHOLDER = "Comment removed";
export const ERASED_POST_IMAGE_URL = "";

export const ERASURE_STEP_RESULT = { DONE: "DONE", WAITING: "WAITING" } as const;
export type ErasureStepResult = (typeof ERASURE_STEP_RESULT)[keyof typeof ERASURE_STEP_RESULT];

export const ERASURE_PAUSE_RECHECK_INTERVAL_MS = millisecondsInDay;

export const RESTRICTED_ACCOUNT_STATUSES: AccountStatus[] = [
  AccountStatus.SUSPENDED,
  AccountStatus.BANNED,
];

export const ERASABLE_ACCOUNT_STATUSES: AccountStatus[] = [AccountStatus.CLOSURE_REQUESTED];

export const ERASED_ACCOUNT_NAME = "Deleted account";
export const ERASED_HANDLE_PREFIX = "erased-";
export const ERASED_EMAIL_DOMAIN = "erased.invalid";

export const IDENTITY_RECORD_AUDIT_TARGET_TYPE = "closed-account-identity";

export const POSTHOG_PERSON_DELETE_TIMEOUT_MS = 10_000;

export const REOPEN_REMINDER_LEAD_DAYS = 2;
export const REOPEN_REMINDER_SWEEP_INTERVAL_MS = millisecondsInHour;
export const REOPEN_REMINDER_BATCH_SIZE = 100;

export const ERASURE_NOTICE_MAX_ATTEMPTS = 5;
export const ERASURE_NOTICE_BATCH_SIZE = 50;

export const CLOSED_ACCOUNT_CONTACT_PURPOSE = {
  ERASURE_CONFIRMATION: "ERASURE_CONFIRMATION",
} as const;
export type ClosedAccountContactPurpose =
  (typeof CLOSED_ACCOUNT_CONTACT_PURPOSE)[keyof typeof CLOSED_ACCOUNT_CONTACT_PURPOSE];
