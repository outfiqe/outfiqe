import type {
  AccountClosureOptionsView,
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
import { isClosedAccountStatus } from "#lib/account-status.utils.js";
import { generateOpaqueToken } from "#lib/opaque-token.utils.js";
import { buildCursorPage, NEXT_PAGE_PROBE_ROWS } from "#lib/pagination.utils.js";
import { isUniqueConstraintError } from "#lib/prisma.utils.js";
import { authErrors } from "#modules/auth/auth.errors.js";
import { brandRepository } from "#modules/brands/brand.repository.js";
import { userRepository } from "#modules/users/user.repository.js";
import type { UserRecord } from "#modules/users/user.types.js";

import { assertNothingOutstanding } from "./account-closure.blockers.js";
import { commitClosure, sendReopenEmail } from "./account-closure.commit.js";
import { closeAccountImmediately } from "./account-closure.immediate.js";
import { assertClosurePasswordConfirmed } from "./account-closure.password.js";
import { isMoneyOwed, listPayoutAccounts } from "./account-closure.payout-account.js";
import { accountClosureRepository, type AdminClosureRow } from "./account-closure.repository.js";
import { accountPrivacyErrors } from "./account-privacy.errors.js";
import type { ListClosureRequestsQuery } from "./account-privacy.schemas.js";
import { isImmediateClosureAccount, toPayoutDetailsView } from "./account-privacy.utils.js";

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
  payoutDetails: toPayoutDetailsView(row, new Date()),
  reopenedAt: row.reopenedAt?.toISOString() ?? null,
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

const closesImmediately = async ({
  id,
  role,
  accountStatus,
}: Pick<UserRecord, "id" | "role" | "accountStatus">): Promise<boolean> => {
  const brandProfile = await brandRepository.findByMemberUserId(id);
  return isImmediateClosureAccount({
    role,
    accountStatus,
    hasBrandMembership: Boolean(brandProfile),
  });
};

const requireUser = async (userId: string): Promise<UserRecord> => {
  const user = await userRepository.findById(userId);
  if (!user) throw authErrors.invalidToken();
  return user;
};

export const accountClosureService = {
  async getOptions(userId: string): Promise<AccountClosureOptionsView> {
    const user = await requireUser(userId);
    const isImmediate = await closesImmediately(user);
    return {
      isImmediate,
      requiresPassword: isImmediate && Boolean(user.passwordHash),
      isMoneyOwed: await isMoneyOwed(userId, prisma),
      payoutAccounts: await listPayoutAccounts(userId, prisma),
    };
  },

  async request(
    userId: string,
    {
      reason,
      password,
      payoutBankAccountId,
      remoteIp,
    }: { reason?: string; password?: string; payoutBankAccountId?: string; remoteIp?: string },
  ): Promise<{ view: AccountClosureRequestView; isNew: boolean }> {
    const user = await requireUser(userId);
    if (isClosedAccountStatus(user.accountStatus)) {
      const latest = await accountClosureRepository.findLatestForUser(userId);
      if (!latest) throw authErrors.accountClosed();
      return { view: toClosureView(latest), isNew: false };
    }

    if (await closesImmediately(user)) {
      await assertClosurePasswordConfirmed(user, password, remoteIp);
      const closed = await closeAccountImmediately(user, reason ?? null, payoutBankAccountId);
      return { view: toClosureView(closed), isNew: true };
    }

    const { request, isNew } = await findOrCreatePending(
      userId,
      AccountClosureSource.SELF_SERVICE,
      reason ?? null,
    );
    return { view: toClosureView(request), isNew };
  },

  async requestFromFacebook(userId: string): Promise<string> {
    const user = await userRepository.findById(userId);
    if (user && isClosedAccountStatus(user.accountStatus)) {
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
    const { status, user } = await requireRequest(requestId);
    if (user.role === UserRole.ADMIN) throw accountPrivacyErrors.cannotCloseAdmin();
    await assertNoOpenShop(user.id);
    if (status !== AccountClosureStatus.PENDING) {
      throw accountPrivacyErrors.requestAlreadyResolved();
    }
    if (user.accountStatus !== AccountStatus.ACTIVE) {
      throw accountPrivacyErrors.closureHeldForRestrictedAccount();
    }
    await assertNothingOutstanding(user.id, prisma);

    await sendReopenEmail(user.email, requestId);

    await commitClosure({
      userId: user.id,
      recordClosure: async (tx, timing) => {
        const payoutBankAccountId = await assertNothingOutstanding(user.id, tx);
        const wasPending = await accountClosureRepository.resolvePending(
          { id: requestId },
          {
            ...timing,
            payoutBankAccountId,
            status: AccountClosureStatus.COMPLETED,
            resolvedById: reviewerUserId,
            resolutionNote: note,
          },
          tx,
        );
        if (!wasPending) throw accountPrivacyErrors.requestAlreadyResolved();
      },
    });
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
