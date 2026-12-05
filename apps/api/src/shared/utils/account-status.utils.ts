import {
  CLOSED_ACCOUNT_STATUSES,
  IRREVERSIBLE_ACCOUNT_STATUSES,
} from "#constants/account-status.constants.js";
import type { AccountStatus } from "#generated/prisma/enums.js";

export const isClosedAccountStatus = (accountStatus: AccountStatus): boolean =>
  CLOSED_ACCOUNT_STATUSES.includes(accountStatus);

export const isIrreversibleAccountStatus = (accountStatus: AccountStatus): boolean =>
  IRREVERSIBLE_ACCOUNT_STATUSES.includes(accountStatus);
