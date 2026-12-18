import { AccountStatus } from "#generated/prisma/enums.js";

export const VISIBLE_PERSON_WHERE = { accountStatus: AccountStatus.ACTIVE } as const;

export const DEACTIVATED_PERSON_NAME = "Deactivated account";

export const ANONYMOUS_REVIEWER_NAME = "Anonymous";
