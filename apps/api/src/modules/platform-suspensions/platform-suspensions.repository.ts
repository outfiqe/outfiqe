import { CLOSED_ACCOUNT_STATUSES } from "#constants/account-status.constants.js";
import { prisma } from "#db/prisma.js";
import { Prisma } from "#generated/prisma/client.js";
import { AccountStatus, BrandRole } from "#generated/prisma/enums.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import type { DbClient } from "#types/db.types.js";

import type { AccountSuspensionState } from "./platform-suspensions.types.js";

const suspensionStateSelect = {
  accountStatus: true,
  suspendedAt: true,
  suspendedBy: true,
  suspensionReason: true,
  suspensionExpiresAt: true,
} as const;

const brandOwnerAccountClosed = {
  memberships: {
    some: { role: BrandRole.OWNER, user: { accountStatus: { in: CLOSED_ACCOUNT_STATUSES } } },
  },
} as const;

export const platformSuspensionsRepository = {
  async findUserSuspensionState(
    userId: string,
    client: DbClient = prisma,
  ): Promise<AccountSuspensionState | null> {
    return client.user.findUnique({ where: { id: userId }, select: suspensionStateSelect });
  },

  async suspendUser(
    input: {
      userId: string;
      suspendedBy: string;
      reason: string;
      expiresAt: Date | null;
    },
    client: DbClient = prisma,
  ): Promise<boolean> {
    const { count } = await client.user.updateMany({
      where: {
        id: input.userId,
        accountStatus: {
          notIn: [AccountStatus.SUSPENDED, AccountStatus.BANNED, ...CLOSED_ACCOUNT_STATUSES],
        },
      },
      data: {
        accountStatus: AccountStatus.SUSPENDED,
        suspendedAt: new Date(),
        suspendedBy: input.suspendedBy,
        suspensionReason: input.reason,
        suspensionExpiresAt: input.expiresAt,
      },
    });
    return count > 0;
  },

  async banUser(
    input: { userId: string; suspendedBy: string; reason: string },
    client: DbClient = prisma,
  ): Promise<boolean> {
    const { count } = await client.user.updateMany({
      where: {
        id: input.userId,
        accountStatus: { notIn: [AccountStatus.BANNED, ...CLOSED_ACCOUNT_STATUSES] },
      },
      data: {
        accountStatus: AccountStatus.BANNED,
        suspendedAt: new Date(),
        suspendedBy: input.suspendedBy,
        suspensionReason: input.reason,
        suspensionExpiresAt: null,
      },
    });
    return count > 0;
  },

  async unsuspendUser(userId: string, client: DbClient = prisma): Promise<boolean> {
    const { count } = await client.user.updateMany({
      where: { id: userId, accountStatus: AccountStatus.SUSPENDED },
      data: {
        accountStatus: AccountStatus.ACTIVE,
        suspendedAt: null,
        suspendedBy: null,
        suspensionReason: null,
        suspensionExpiresAt: null,
      },
    });
    return count > 0;
  },

  async unbanUser(userId: string, client: DbClient = prisma): Promise<boolean> {
    const { count } = await client.user.updateMany({
      where: { id: userId, accountStatus: AccountStatus.BANNED },
      data: {
        accountStatus: AccountStatus.ACTIVE,
        suspendedAt: null,
        suspendedBy: null,
        suspensionReason: null,
        suspensionExpiresAt: null,
      },
    });
    return count > 0;
  },

  async clearPostingRestriction(
    userId: string,
    now: Date,
    client: DbClient = prisma,
  ): Promise<boolean> {
    const { count } = await client.user.updateMany({
      where: { id: userId, postingRestrictedUntil: { gt: now } },
      data: { postingRestrictedUntil: null },
    });
    return count > 0;
  },

  async findExpiredSuspendedUserIds(now: Date, client: DbClient = prisma): Promise<string[]> {
    const rows = await client.user.findMany({
      where: { accountStatus: AccountStatus.SUSPENDED, suspensionExpiresAt: { lte: now } },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  },

  async findBrandSuspensionState(
    brandId: string,
    client: DbClient = prisma,
  ): Promise<AccountSuspensionState | null> {
    return client.brand.findUnique({ where: { id: brandId }, select: suspensionStateSelect });
  },

  async suspendBrand(
    input: { brandId: string; suspendedBy: string; reason: string; expiresAt: Date | null },
    client: DbClient = prisma,
  ): Promise<boolean> {
    const { count } = await client.brand.updateMany({
      where: { id: input.brandId, accountStatus: { not: AccountStatus.SUSPENDED } },
      data: {
        accountStatus: AccountStatus.SUSPENDED,
        suspendedAt: new Date(),
        suspendedBy: input.suspendedBy,
        suspensionReason: input.reason,
        suspensionExpiresAt: input.expiresAt,
      },
    });
    return count > 0;
  },

  async lockBrandRow(brandId: string, client: DbClient): Promise<void> {
    await client.$queryRaw(
      Prisma.sql`SELECT id FROM brands WHERE id = ${brandId}::uuid FOR UPDATE`,
    );
  },

  async isBrandOwnerAccountClosed(brandId: string, client: DbClient = prisma): Promise<boolean> {
    const closedOwnerBrandCount = await client.brand.count({
      where: { id: brandId, ...brandOwnerAccountClosed },
    });
    return closedOwnerBrandCount > 0;
  },

  async unsuspendBrand(brandId: string, client: DbClient = prisma): Promise<boolean> {
    const { count } = await client.brand.updateMany({
      where: { id: brandId, accountStatus: AccountStatus.SUSPENDED, NOT: brandOwnerAccountClosed },
      data: {
        accountStatus: AccountStatus.ACTIVE,
        suspendedAt: null,
        suspendedBy: null,
        suspensionReason: null,
        suspensionExpiresAt: null,
      },
    });
    return count > 0;
  },

  async findExpiredSuspendedBrandIds(now: Date, client: DbClient = prisma): Promise<string[]> {
    const rows = await client.brand.findMany({
      where: {
        accountStatus: AccountStatus.SUSPENDED,
        suspensionExpiresAt: { lte: now },
        NOT: brandOwnerAccountClosed,
      },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  },

  async findLatestBanActorUserId(
    userId: string,
    client: DbClient = prisma,
  ): Promise<string | null> {
    const entry = await client.platformAuditLog.findFirst({
      where: { targetType: "user", targetId: userId, action: PLATFORM_AUDIT_ACTION.USER_BANNED },
      orderBy: { createdAt: "desc" },
      select: { actorUserId: true },
    });
    return entry?.actorUserId ?? null;
  },
};
