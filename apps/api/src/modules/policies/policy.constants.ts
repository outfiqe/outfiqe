import { minutesToMilliseconds } from "date-fns/minutesToMilliseconds";

import { CreatorStatus, PolicyDocumentType, UserRole } from "#generated/prisma/enums.js";

export const POLICY_AUDIENCE = {
  USER: "USER",
  BRAND: "BRAND",
  CREATOR: "CREATOR",
  COMMUNITY: "COMMUNITY",
} as const;

export type PolicyAudience = (typeof POLICY_AUDIENCE)[keyof typeof POLICY_AUDIENCE];

export const DOCUMENT_TYPES_BY_AUDIENCE: Record<PolicyAudience, readonly PolicyDocumentType[]> = {
  [POLICY_AUDIENCE.USER]: [PolicyDocumentType.TERMS_OF_SERVICE, PolicyDocumentType.PRIVACY_POLICY],
  [POLICY_AUDIENCE.BRAND]: [PolicyDocumentType.SELLER_AGREEMENT],
  [POLICY_AUDIENCE.CREATOR]: [PolicyDocumentType.CREATOR_TERMS],
  [POLICY_AUDIENCE.COMMUNITY]: [PolicyDocumentType.COMMUNITY_GUIDELINES],
};

export const ELIGIBLE_AUDIENCES_BY_ROLE: Record<UserRole, readonly PolicyAudience[]> = {
  [UserRole.CUSTOMER]: [POLICY_AUDIENCE.USER, POLICY_AUDIENCE.CREATOR, POLICY_AUDIENCE.COMMUNITY],
  [UserRole.BRAND_OWNER]: [POLICY_AUDIENCE.USER, POLICY_AUDIENCE.BRAND],
  [UserRole.ADMIN]: [],
  [UserRole.TENANT_STAFF]: [],
  [UserRole.RIDER]: [],
};

export const SHOPPER_SIGNUP_AUDIENCES: PolicyAudience[] = [
  POLICY_AUDIENCE.USER,
  POLICY_AUDIENCE.COMMUNITY,
];

export const AUDIENCES_ASKED_ONLY_ON_REQUEST: readonly PolicyAudience[] = [
  POLICY_AUDIENCE.COMMUNITY,
];

export const USER_AGREEMENT_SUBJECT_ROLES: UserRole[] = [UserRole.CUSTOMER, UserRole.BRAND_OWNER];

export const CREATOR_TERMS_SUBJECT_STATUSES: CreatorStatus[] = [CreatorStatus.APPROVED];

export const POLICY_TITLE_MAX_LENGTH = 200;
export const POLICY_BODY_MAX_LENGTH = 60_000;
export const POLICY_CHANGE_SUMMARY_MAX_LENGTH = 1_000;
export const SIGNATORY_FIELD_MIN_LENGTH = 2;
export const SIGNATORY_FIELD_MAX_LENGTH = 100;
export const ACCEPTED_VERSION_IDS_MAX = 20;
export const USER_AGENT_MAX_LENGTH = 512;
export const EMAIL_FILTER_MAX_LENGTH = 254;

export const DEFAULT_POLICY_PAGE_SIZE = 20;
export const MAX_POLICY_PAGE_SIZE = 100;

export const FIRST_VERSION_NUMBER = 1;
export const NEXT_VERSION_STEP = 1;

export const EFFECTIVE_AT_PAST_TOLERANCE_MS = minutesToMilliseconds(5);

export const ACCEPTANCE_RATE_LIMIT_WINDOW_MS = minutesToMilliseconds(15);
export const ACCEPTANCE_RATE_LIMIT_MAX_REQUESTS = 30;

export const AGREEMENT_REQUIRED_CODE = "AGREEMENT_REQUIRED";
export const AGREEMENT_REQUIRED_MESSAGE = "Please accept the latest agreements to continue.";

export const POLICY_VERSION_AUDIT_TARGET_TYPE = "policy-version";
