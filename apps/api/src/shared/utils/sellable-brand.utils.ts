import { AccountStatus } from "#generated/prisma/enums.js";

export type BrandSellingState = {
  accountStatus: AccountStatus;
  sellingHeldAt: Date | null;
};

export const isBrandSellable = ({ accountStatus, sellingHeldAt }: BrandSellingState): boolean =>
  accountStatus === AccountStatus.ACTIVE && sellingHeldAt === null;
