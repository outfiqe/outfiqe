import type { AccountClosureBlocker } from "@outfiqe/types";
import { millisecondsInDay, millisecondsInHour, millisecondsInMinute } from "date-fns/constants";

import {
  AccountStatus,
  CommissionStatus,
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
export const REOPEN_IP_RATE_LIMIT_WINDOW_MS = 15 * millisecondsInMinute;
export const REOPEN_IP_RATE_LIMIT_MAX_REQUESTS = 10;
export const REOPEN_TOKEN_MAX_LENGTH = 2_000;

export const CLOSURE_PASSWORD_MAX_LENGTH = 128;

export const CLOSURE_BLOCKERS = [
  "OPEN_ORDERS",
  "RECENT_DELIVERIES",
  "UNSETTLED_REFUNDS",
  "OPEN_DELIVERY_DISPUTES",
  "OPEN_OUTFIT_OFFERS",
  "PAYOUT_ACCOUNT_NEEDED",
] as const satisfies readonly AccountClosureBlocker[];

export const OPEN_ORDER_STATUSES: FulfilmentStatus[] = [
  FulfilmentStatus.PLACED,
  FulfilmentStatus.PACKED,
  FulfilmentStatus.SHIPPED,
];

export const UNPAID_COMMISSION_STATUSES: CommissionStatus[] = [
  CommissionStatus.PENDING,
  CommissionStatus.APPROVED,
  CommissionStatus.AVAILABLE,
];

export const CLOSURE_PAYOUT_SWEEP_INTERVAL_MS = millisecondsInHour;
export const CLOSURE_PAYOUT_SWEEP_BATCH_SIZE = 100;

export const PAYOUT_ELIGIBLE_ACCOUNT_STATUSES: AccountStatus[] = [
  AccountStatus.CLOSURE_REQUESTED,
  AccountStatus.ERASURE_PENDING,
  AccountStatus.ERASED,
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

export const DEFERRED_ERASURE_RECHECK_INTERVAL_MS = millisecondsInDay;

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
  CLOSURE_PAYOUT_NOTICE: "CLOSURE_PAYOUT_NOTICE",
  CLOSURE_FINANCIAL_NOTICE: "CLOSURE_FINANCIAL_NOTICE",
} as const;
export type ClosedAccountContactPurpose =
  (typeof CLOSED_ACCOUNT_CONTACT_PURPOSE)[keyof typeof CLOSED_ACCOUNT_CONTACT_PURPOSE];

export const CLOSURE_PAYOUT_LINK_VALIDITY_DAYS = 7;
export const CLOSURE_PAYOUT_LINK_TOKEN_BYTES = 32;
export const CLOSURE_PAYOUT_LINK_TOKEN_MAX_LENGTH = 200;
export const CLOSURE_PAYOUT_LINK_PATH = "/closure-payout-details";
export const CLOSURE_PAYOUT_LINK_MAX_FAILED_ATTEMPTS = 5;
export const CLOSURE_PAYOUT_LINK_REPLACED_REASON = "replaced";
export const CLOSURE_PAYOUT_LINK_UNDELIVERED_REASON = "email not delivered";
export const CLOSURE_PAYOUT_LINK_REVOKE_REASON_MAX_LENGTH = 500;
export const CLOSURE_PAYOUT_LINK_RATE_LIMIT_WINDOW_MS = millisecondsInHour;
export const CLOSURE_PAYOUT_VERIFY_IP_RATE_LIMIT_MAX_REQUESTS = 20;
export const CLOSURE_PAYOUT_VERIFY_LINK_RATE_LIMIT_MAX_REQUESTS = 10;
export const CLOSURE_PAYOUT_BANKS_IP_RATE_LIMIT_MAX_REQUESTS = 60;
export const CLOSURE_PAYOUT_SUBMIT_IP_RATE_LIMIT_MAX_REQUESTS = 10;
export const CLOSURE_PAYOUT_SUBMIT_LINK_RATE_LIMIT_MAX_REQUESTS = 5;
