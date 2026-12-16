import { AccountStatus } from "#generated/prisma/enums.js";

export const SELLABLE_BRAND_WHERE = {
  accountStatus: AccountStatus.ACTIVE,
  sellingHeldAt: null,
} as const;
