import { AccountStatus } from "#generated/prisma/enums.js";

export const IRREVERSIBLE_ACCOUNT_STATUSES: AccountStatus[] = [
  AccountStatus.ERASURE_PENDING,
  AccountStatus.ERASED,
];

export const CLOSED_ACCOUNT_STATUSES: AccountStatus[] = [
  AccountStatus.CLOSURE_REQUESTED,
  ...IRREVERSIBLE_ACCOUNT_STATUSES,
];
