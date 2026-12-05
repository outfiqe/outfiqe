import type {
  AccountClosureRequestView,
  AdminAccountClosureRequestPage,
  AdminAccountClosureRequestView,
} from "@outfiqe/types";

import { prisma } from "#db/prisma.js";
import type { AccountClosureRequest } from "#generated/prisma/client.js";
import {
  AccountClosureSource,
  AccountClosureStatus,
  AccountStatus,
  BrandRole,
  UserRole,
} from "#generated/prisma/enums.js";
import { generateOpaqueToken } from "#lib/opaque-token.utils.js";
import { buildCursorPage, NEXT_PAGE_PROBE_ROWS } from "#lib/pagination.utils.js";
import { isUniqueConstraintError } from "#lib/prisma.utils.js";
import logger from "#lib/winston.utils.js";
import { authRepository } from "#modules/auth/auth.repository.js";
import { brandRepository } from "#modules/brands/brand.repository.js";
import { userRepository } from "#modules/users/user.repository.js";
import { markAccountClosed } from "#redis/closed-account.js";
import { describeError } from "#redis/redis.utils.js";
import { userRoom } from "#socket/socket.keys.js";
import { getIO } from "#socket/socket.server.js";

import { accountClosureRepository, type AdminClosureRow } from "./account-closure.repository.js";
import { accountPrivacyErrors } from "./account-privacy.errors.js";
import type { ListClosureRequestsQuery } from "./account-privacy.schemas.js";

const CLOSE_UNDERLYING_CONNECTION = true;

type ClosureViewSource = Pick<
  AccountClosureRequest,
  "id" | "status" | "source" | "reason" | "confirmationCode" | "requestedAt" | "resolvedAt"
>;

const toClosureView = ({
  id,
  status,
  source,
  reason,
  confirmationCode,
  requestedAt,
  resolvedAt,
}: ClosureViewSource): AccountClosureRequestView => ({
  id,
  status,
  source,
  reason,
  confirmationCode,
  requestedAt: requestedAt.toISOString(),
  resolvedAt: resolvedAt?.toISOString() ?? null,
});

const toAdminClosureView = (row: AdminClosureRow): AdminAccountClosureRequestView => ({
  ...toClosureView(row),
  resolutionNote: row.resolutionNote,
  resolvedByName: row.resolvedBy?.name ?? null,
  user: row.user,
});

const findOrCreatePending = async (
  userId: string,
  source: AccountClosureSource,
  reason: string | null,
): Promise<{ request: AccountClosureRequest; isNew: boolean }> => {
  const pending = await accountClosureRepository.findPendingForUser(userId);
  if (pending) return { request: pending, isNew: false };

  try {
    const request = await accountClosureRepository.create({
      userId,
      source,
      reason,
      confirmationCode: generateOpaqueToken(),
    });
    return { request, isNew: true };
  } catch (error) {
    if (!isUniqueConstraintError(error)) throw error;
    const concurrentRequest = await accountClosureRepository.findPendingForUser(userId);
    if (!concurrentRequest) throw error;
    return { request: concurrentRequest, isNew: false };
  }
};

const disconnectSockets = async (userId: string): Promise<void> => {
  try {
    await getIO().in(userRoom(userId)).disconnectSockets(CLOSE_UNDERLYING_CONNECTION);
  } catch (error) {
    logger.error(`Failed to disconnect closed account ${userId}: ${describeError(error)}`);
  }
};

const requireRequest = async (requestId: string) => {
  const request = await accountClosureRepository.findById(requestId);
  if (!request) throw accountPrivacyErrors.requestNotFound();
  return request;
};

const assertNoOpenShop = async (userId: string): Promise<void> => {
  const profile = await brandRepository.findByMemberUserId(userId);
  if (profile?.membershipRole !== BrandRole.OWNER) return;

  const accountStatus = await brandRepository.findAccountStatus(profile.brand.id);
  if (accountStatus === AccountStatus.ACTIVE) throw accountPrivacyErrors.shopStillOpen();
};

export const accountClosureService = {
  async request(
    userId: string,
    reason: string | undefined,
  ): Promise<{ view: AccountClosureRequestView; isNew: boolean }> {
    const { request, isNew } = await findOrCreatePending(
      userId,
      AccountClosureSource.SELF_SERVICE,
      reason ?? null,
    );
    return { view: toClosureView(request), isNew };
  },

  async requestFromFacebook(userId: string): Promise<string> {
    const user = await userRepository.findById(userId);
    if (user?.accountStatus === AccountStatus.CLOSED) {
      const latest = await accountClosureRepository.findLatestForUser(userId);
      if (latest) return latest.confirmationCode;
    }
    const { request } = await findOrCreatePending(
      userId,
      AccountClosureSource.FACEBOOK_DATA_DELETION,
      null,
    );
    return request.confirmationCode;
  },

  async getOwn(userId: string): Promise<AccountClosureRequestView | null> {
    const latest = await accountClosureRepository.findLatestForUser(userId);
    return latest ? toClosureView(latest) : null;
  },

  async cancelOwn(userId: string): Promise<void> {
    const wasCancelled = await accountClosureRepository.resolvePending(
      { userId },
      { status: AccountClosureStatus.CANCELLED, resolvedById: userId, resolutionNote: null },
    );
    if (!wasCancelled) throw accountPrivacyErrors.requestNotFound();
  },

  async listForAdmin({
    status,
    cursor,
    limit,
  }: ListClosureRequestsQuery): Promise<AdminAccountClosureRequestPage> {
    const rows = await accountClosureRepository.listForAdmin({
      status,
      cursor,
      take: limit + NEXT_PAGE_PROBE_ROWS,
    });
    const { items, nextCursor } = buildCursorPage(rows, limit, (row) => row.id);
    return { requests: items.map(toAdminClosureView), nextCursor };
  },

  async complete(requestId: string, reviewerUserId: string, note: string): Promise<string> {
    const { user } = await requireRequest(requestId);
    if (user.role === UserRole.ADMIN) throw accountPrivacyErrors.cannotCloseAdmin();
    await assertNoOpenShop(user.id);

    await prisma.$transaction(async (tx) => {
      const wasPending = await accountClosureRepository.resolvePending(
        { id: requestId },
        {
          status: AccountClosureStatus.COMPLETED,
          resolvedById: reviewerUserId,
          resolutionNote: note,
        },
        tx,
      );
      if (!wasPending) throw accountPrivacyErrors.requestAlreadyResolved();

      await userRepository.markClosed(user.id, tx);
      await authRepository.deleteAllRefreshTokensForUser(user.id, tx);
    });

    await markAccountClosed(user.id);
    await disconnectSockets(user.id);
    return user.id;
  },

  async cancel(
    requestId: string,
    reviewerUserId: string,
    note: string | undefined,
  ): Promise<string> {
    const { user } = await requireRequest(requestId);
    const wasCancelled = await accountClosureRepository.resolvePending(
      { id: requestId },
      {
        status: AccountClosureStatus.CANCELLED,
        resolvedById: reviewerUserId,
        resolutionNote: note ?? null,
      },
    );
    if (!wasCancelled) throw accountPrivacyErrors.requestAlreadyResolved();
    return user.id;
  },
};
