import type { AccountClosureBlocker } from "@outfiqe/types";

import { AccountStatus, UserRole } from "#generated/prisma/enums.js";

import { CLOSURE_BLOCKERS, DATA_EXPORT_COLLECTION_LIMIT } from "./account-privacy.constants.js";

export const createCollectionCapper = (limit: number = DATA_EXPORT_COLLECTION_LIMIT) => {
  const truncatedCollections: string[] = [];

  const capCollection = <Row>(name: string, rows: Row[]): Row[] => {
    if (rows.length > limit) truncatedCollections.push(name);
    return rows.slice(0, limit);
  };

  return { capCollection, truncatedCollections };
};

export const isImmediateClosureAccount = ({
  role,
  accountStatus,
  hasBrandMembership,
}: {
  role: UserRole;
  accountStatus: AccountStatus;
  hasBrandMembership: boolean;
}): boolean =>
  role === UserRole.CUSTOMER && accountStatus === AccountStatus.ACTIVE && !hasBrandMembership;

const NOTHING_OUTSTANDING = 0;

export const toClosureBlockers = (
  outstanding: Record<AccountClosureBlocker, number>,
): AccountClosureBlocker[] =>
  CLOSURE_BLOCKERS.filter((blocker) => outstanding[blocker] > NOTHING_OUTSTANDING);
