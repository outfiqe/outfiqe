import { CLOSED_ACCOUNT_STATUSES } from "#constants/account-status.constants.js";
import { VISIBLE_PERSON_WHERE } from "#constants/person-visibility.constants.js";
import { prisma } from "#db/prisma.js";
import { Prisma } from "#generated/prisma/client.js";
import { AccountStatus, type CreatorStatus, type UserRole } from "#generated/prisma/enums.js";
import {
  HandleCollisionError,
  runWithHandleCollisionRetry,
  slugifyHandle,
  withHandleSuffix,
} from "#lib/handle.utils.js";
import { uniqueConstraintTargetIncludes } from "#lib/prisma.utils.js";
import {
  type ImageAssetForResponsiveImage,
  RESPONSIVE_IMAGE_ASSET_SELECT,
} from "#lib/responsive-image.utils.js";
import type { DbClient } from "#types/db.types.js";

import type {
  CreateUserInput,
  UpdateUserProfileInput,
  UserRecord,
  UserSearchResult,
} from "./user.types.js";

const MAX_HANDLE_ATTEMPTS = 5;
const UNSUFFIXED_HANDLE_ATTEMPT = 0;
const HANDLE_COLUMN_NAME = "handle";

const findAvailableHandle = async (client: DbClient, base: string): Promise<string> => {
  for (let attempt = 0; attempt < MAX_HANDLE_ATTEMPTS; attempt++) {
    const candidate = attempt === UNSUFFIXED_HANDLE_ATTEMPT ? base : withHandleSuffix(base);
    const holder = await client.user.findUnique({
      where: { handle: candidate },
      select: { id: true },
    });
    if (!holder) return candidate;
  }

  throw new HandleCollisionError();
};

const createWithUniqueHandle = async (
  client: DbClient,
  userData: Omit<Prisma.UserUncheckedCreateInput, "handle">,
  name: string,
): Promise<UserRecord> => {
  const handle = await findAvailableHandle(client, slugifyHandle(name));
  try {
    return await client.user.create({ data: { ...userData, handle } });
  } catch (error) {
    if (uniqueConstraintTargetIncludes(error, HANDLE_COLUMN_NAME)) throw new HandleCollisionError();
    throw error;
  }
};

const createRetryingWhenOwningConnection = (
  callerTransaction: DbClient | undefined,
  createWithClient: (client: DbClient) => Promise<UserRecord>,
): Promise<UserRecord> =>
  callerTransaction
    ? createWithClient(callerTransaction)
    : runWithHandleCollisionRetry(() => createWithClient(prisma));

export const userRepository = {
  async findClosedAccountIds(userIds: string[], client: DbClient = prisma): Promise<Set<string>> {
    const closedUsers = await client.user.findMany({
      where: { id: { in: userIds }, accountStatus: { in: CLOSED_ACCOUNT_STATUSES } },
      select: { id: true },
    });
    return new Set(closedUsers.map(({ id }) => id));
  },

  async closeActiveAccount(userId: string, client: DbClient = prisma): Promise<boolean> {
    const { count } = await client.user.updateMany({
      where: { id: userId, accountStatus: AccountStatus.ACTIVE },
      data: { accountStatus: AccountStatus.CLOSURE_REQUESTED },
    });
    return count > 0;
  },

  async reactivateClosed(userId: string, client: DbClient = prisma): Promise<boolean> {
    const { count } = await client.user.updateMany({
      where: { id: userId, accountStatus: AccountStatus.CLOSURE_REQUESTED },
      data: { accountStatus: AccountStatus.ACTIVE },
    });
    return count > 0;
  },

  async create(
    input: CreateUserInput & { passwordHash: string },
    client?: DbClient,
  ): Promise<UserRecord> {
    return createRetryingWhenOwningConnection(client, (dbClient) =>
      createWithUniqueHandle(
        dbClient,
        {
          email: input.email,
          name: input.name,
          phone: input.phone,
          passwordHash: input.passwordHash,
          ...(input.role !== undefined ? { role: input.role } : {}),
          ...(input.emailVerified !== undefined ? { emailVerified: input.emailVerified } : {}),
        },
        input.name,
      ),
    );
  },

  async createOAuthOnlyUser(
    input: { name: string; email: string; avatarUrl: string | null },
    client?: DbClient,
  ): Promise<UserRecord> {
    return createRetryingWhenOwningConnection(client, (dbClient) =>
      createWithUniqueHandle(
        dbClient,
        {
          email: input.email,
          name: input.name,
          phone: null,
          passwordHash: null,
          avatarUrl: input.avatarUrl,
          emailVerified: true,
        },
        input.name,
      ),
    );
  },

  async findByEmail(email: string): Promise<UserRecord | null> {
    return prisma.user.findUnique({ where: { email } });
  },

  async findByPhone(phone: string): Promise<UserRecord | null> {
    return prisma.user.findUnique({ where: { phone } });
  },

  async findById(id: string, client: DbClient = prisma): Promise<UserRecord | null> {
    return client.user.findUnique({ where: { id } });
  },

  async findByHandle(handle: string): Promise<UserRecord | null> {
    return prisma.user.findUnique({ where: { handle } });
  },

  async findWithAvatarAssetByHandle(
    handle: string,
  ): Promise<(UserRecord & { avatarImageAsset: ImageAssetForResponsiveImage | null }) | null> {
    return prisma.user.findUnique({
      where: { handle },
      include: { avatarImageAsset: { select: RESPONSIVE_IMAGE_ASSET_SELECT } },
    });
  },

  async findHiddenPeople({
    ids,
    handles,
  }: {
    ids: string[];
    handles: string[];
  }): Promise<{ id: string; handle: string }[]> {
    if (ids.length === 0 && handles.length === 0) return [];
    return prisma.user.findMany({
      where: { NOT: VISIBLE_PERSON_WHERE, OR: [{ id: { in: ids } }, { handle: { in: handles } }] },
      select: { id: true, handle: true },
    });
  },

  async findVisibleIds(ids: string[]): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    const visibleUsers = await prisma.user.findMany({
      where: { id: { in: ids }, ...VISIBLE_PERSON_WHERE },
      select: { id: true },
    });
    return new Set(visibleUsers.map(({ id }) => id));
  },

  async findVisibleManyByIds(ids: string[], q?: string): Promise<UserRecord[]> {
    if (ids.length === 0) return [];
    return prisma.user.findMany({
      where: {
        id: { in: ids },
        ...VISIBLE_PERSON_WHERE,
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { handle: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
    });
  },

  async list(params: { q?: string; cursor?: string; limit: number }): Promise<UserRecord[]> {
    const { q, cursor, limit } = params;
    return prisma.user.findMany({
      where: q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { handle: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
            ],
          }
        : undefined,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
  },

  async search(query: string, limit: number): Promise<UserSearchResult[]> {
    return prisma.$queryRaw<UserSearchResult[]>(Prisma.sql`
      SELECT id, name, handle, avatar_url AS "avatarUrl"
      FROM search_users(${query}, ${limit})
    `);
  },

  async findIdsByRole(role: UserRole): Promise<string[]> {
    const rows = await prisma.user.findMany({ where: { role }, select: { id: true } });
    return rows.map((row) => row.id);
  },

  async markEmailVerified(id: string, client: DbClient = prisma): Promise<void> {
    await client.user.update({ where: { id }, data: { emailVerified: true } });
  },

  async updateLastSeenAt(id: string, lastSeenAt: Date): Promise<void> {
    await prisma.user.update({ where: { id }, data: { lastSeenAt } });
  },

  async findLastSeenAtByIds(ids: string[]): Promise<Map<string, Date | null>> {
    if (ids.length === 0) return new Map();
    const rows = await prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, lastSeenAt: true },
    });
    return new Map(rows.map((row) => [row.id, row.lastSeenAt]));
  },

  async updatePasswordHash(
    id: string,
    passwordHash: string,
    client: DbClient = prisma,
  ): Promise<void> {
    await client.user.update({ where: { id }, data: { passwordHash } });
  },

  async updateProfile(id: string, profileInput: UpdateUserProfileInput): Promise<UserRecord> {
    return prisma.user.update({ where: { id }, data: profileInput });
  },

  async updateCreatorStatus(
    id: string,
    creatorStatusUpdate: {
      creatorStatus: CreatorStatus;
      isCreator?: boolean;
      creatorApprovedAt?: Date;
    },
  ): Promise<UserRecord> {
    return prisma.user.update({ where: { id }, data: creatorStatusUpdate });
  },

  async searchCreatorIds(
    query: string,
    { limit, offset }: { limit: number; offset: number },
  ): Promise<{ ids: string[]; total: number }> {
    const rows = await prisma.$queryRaw<{ id: string; total_count: bigint }[]>(Prisma.sql`
      SELECT id, total_count FROM search_creators(${query}, ${limit}, ${offset})
    `);

    const [first] = rows;
    return { ids: rows.map((row) => row.id), total: first ? Number(first.total_count) : 0 };
  },

  async listByCreatorStatus(
    status: CreatorStatus | undefined,
    { cursor, limit }: { cursor?: string; limit: number },
  ): Promise<UserRecord[]> {
    return prisma.user.findMany({
      where: status ? { creatorStatus: status } : undefined,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
  },
};
