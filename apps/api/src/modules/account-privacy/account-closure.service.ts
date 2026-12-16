import type {
  AccountClosureBlocker,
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
import { CLOSURE_REQUEST_VOID_REASON } from "#modules/commissions/commission.constants.js";
import { commissionRepository } from "#modules/commissions/commission.repository.js";
import { userRepository } from "#modules/users/user.repository.js";
import type { UserRecord } from "#modules/users/user.types.js";
import { getPayableCreatorBalances } from "#modules/withdraw/withdraw.balance.js";
import { withdrawRepository } from "#modules/withdraw/withdraw.repository.js";

import { assertNothingOutstanding, assessSelfServiceClosure } from "./account-closure.blockers.js";
import { lockOwnedBrandsAndAssertSuspended } from "./account-closure.brand.js";
import { cancelPendingRequest } from "./account-closure.cancel.js";
import {
  assertClosureCodeValid,
  discardUsedClosureCode,
  issueClosureCode,
  withdrawIssuedClosureCode,
} from "./account-closure.code.js";
import { commitClosure } from "./account-closure.commit.js";
import {
  sendClosureCodeEmail,
  sendClosureRequestDeclinedEmail,
  sendClosureRequestReceivedEmail,
  sendReopenEmailAfterClosure,
} from "./account-closure.emails.js";
import { closeAccountImmediately } from "./account-closure.immediate.js";
import { assertClosurePasswordConfirmed } from "./account-closure.password.js";
import { accountClosureRepository, type AdminClosureRow } from "./account-closure.repository.js";
import { accountPrivacyErrors } from "./account-privacy.errors.js";
import type { ListClosureRequestsQuery } from "./account-privacy.schemas.js";
import { isImmediateClosureAccount } from "./account-privacy.utils.js";

type ClosureViewSource = Pick<
  AccountClosureRequest,
  "id" | "status" | "source" | "reason" | "confirmationCode" | "requestedAt" | "resolvedAt"
>;

const NO_BLOCKERS = 0;
const NO_BALANCE = 0;
const BANK_ACCOUNT_BLOCKER: AccountClosureBlocker = "BANK_ACCOUNT_NEEDED";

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

type ClosureMoneyByUserId = {
  payableBalances: Map<string, number>;
  userIdsWithOpenFinalPayout: Set<string>;
};

const toAdminClosureView = (
  row: AdminClosureRow,
  { payableBalances, userIdsWithOpenFinalPayout }: ClosureMoneyByUserId,
): AdminAccountClosureRequestView => ({
  ...toClosureView(row),
  reopenedAt: row.reopenedAt?.toISOString() ?? null,
  resolutionNote: row.resolutionNote,
  resolvedByName: row.resolvedBy?.name ?? null,
  balanceOwed: payableBalances.get(row.user.id) ?? NO_BALANCE,
  forfeitedBalanceAmount: row.forfeitedBalanceAmount,
  hasOpenFinalPayout: userIdsWithOpenFinalPayout.has(row.user.id),
  user: row.user,
});

const loadClosureMoneyForPendingRows = async (
  rows: AdminClosureRow[],
): Promise<ClosureMoneyByUserId> => {
  const pendingUserIds = rows
    .filter(({ status }) => status === AccountClosureStatus.PENDING)
    .map(({ user }) => user.id);
  const [payableBalances, userIdsWithOpenFinalPayout] = await Promise.all([
    getPayableCreatorBalances(pendingUserIds),
    withdrawRepository.findCreatorsWithOpenFinalPayout(pendingUserIds),
  ]);
  return { payableBalances, userIdsWithOpenFinalPayout };
};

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

const fileOrCloseRequest = async (
  user: UserRecord,
  { reason, shouldForfeitSmallBalance }: { reason?: string; shouldForfeitSmallBalance: boolean },
): Promise<{ view: AccountClosureRequestView; isNew: boolean }> => {
  const { id: userId, email } = user;
  const isImmediateAccount = await closesImmediately(user);
  if (shouldForfeitSmallBalance && !isImmediateAccount) {
    throw accountPrivacyErrors.smallBalanceNotForfeitable();
  }

  if (isImmediateAccount) {
    const { closureRoute, blockers, smallBalance } = await assessSelfServiceClosure(userId, prisma);
    const blockersAfterOptIn = shouldForfeitSmallBalance
      ? blockers.filter((blocker) => blocker !== BANK_ACCOUNT_BLOCKER)
      : blockers;
    if (blockersAfterOptIn.length > NO_BLOCKERS) {
      throw accountPrivacyErrors.closureBlocked(blockersAfterOptIn);
    }
    if (shouldForfeitSmallBalance && !smallBalance?.canForfeit) {
      throw accountPrivacyErrors.smallBalanceNotForfeitable();
    }
    if (shouldForfeitSmallBalance || closureRoute === "IMMEDIATE") {
      const closed = await closeAccountImmediately(user, {
        reason: reason ?? null,
        shouldForfeitSmallBalance,
      });
      return { view: toClosureView(closed), isNew: true };
    }
  }

  const { request, isNew } = await findOrCreatePending(
    userId,
    AccountClosureSource.SELF_SERVICE,
    reason ?? null,
  );
  if (isNew) await sendClosureRequestReceivedEmail(email, request.id);
  return { view: toClosureView(request), isNew };
};

export const accountClosureService = {
  async getOptions(userId: string): Promise<AccountClosureOptionsView> {
    const user = await requireUser(userId);
    const isImmediateAccount = await closesImmediately(user);
    const requiresPassword = Boolean(user.passwordHash);
    if (!isImmediateAccount) {
      return { closureRoute: "STAFF_REVIEW", requiresPassword, smallBalance: null };
    }

    const { closureRoute, smallBalance } = await assessSelfServiceClosure(userId, prisma);
    return { closureRoute, requiresPassword, smallBalance };
  },

  async sendClosureCode(
    userId: string,
    { password, remoteIp }: { password?: string; remoteIp?: string },
  ): Promise<void> {
    const user = await requireUser(userId);
    if (isClosedAccountStatus(user.accountStatus)) throw authErrors.accountClosed();

    await assertClosurePasswordConfirmed(user, password, remoteIp);
    const code = await issueClosureCode(userId);
    try {
      await sendClosureCodeEmail(user.email, code);
    } catch (error) {
      await withdrawIssuedClosureCode(userId);
      throw error;
    }
  },

  async request(
    userId: string,
    {
      reason,
      code,
      shouldForfeitSmallBalance,
    }: { reason?: string; code: string; shouldForfeitSmallBalance: boolean },
  ): Promise<{ view: AccountClosureRequestView; isNew: boolean }> {
    const user = await requireUser(userId);
    if (isClosedAccountStatus(user.accountStatus)) {
      const latest = await accountClosureRepository.findLatestForUser(userId);
      if (!latest) throw authErrors.accountClosed();
      return { view: toClosureView(latest), isNew: false };
    }

    await assertClosureCodeValid(userId, code);

    const result = await fileOrCloseRequest(user, { reason, shouldForfeitSmallBalance });
    await discardUsedClosureCode(userId);
    return result;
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
    const wasCancelled = await cancelPendingRequest(
      { userId },
      { resolvedById: userId, resolutionNote: null },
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
    const closureMoney = await loadClosureMoneyForPendingRows(items);
    return { requests: items.map((row) => toAdminClosureView(row, closureMoney)), nextCursor };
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

    const { reopenableUntil } = await commitClosure({
      userId: user.id,
      recordClosure: async (tx, timing) => {
        await lockOwnedBrandsAndAssertSuspended(user.id, tx);
        await commissionRepository.voidHeldForClosureRequest(
          tx,
          requestId,
          CLOSURE_REQUEST_VOID_REASON,
        );
        await assertNothingOutstanding(user.id, tx);
        const wasPending = await accountClosureRepository.resolvePending(
          { id: requestId },
          {
            ...timing,
            status: AccountClosureStatus.COMPLETED,
            resolvedById: reviewerUserId,
            resolutionNote: note,
          },
          tx,
        );
        if (!wasPending) throw accountPrivacyErrors.requestAlreadyResolved();
      },
    });
    await sendReopenEmailAfterClosure(user.email, requestId, reopenableUntil);
    return user.id;
  },

  async cancel(
    requestId: string,
    reviewerUserId: string,
    note: string | undefined,
  ): Promise<string> {
    const { user } = await requireRequest(requestId);
    const staffNote = note ?? null;
    const wasCancelled = await cancelPendingRequest(
      { id: requestId },
      { resolvedById: reviewerUserId, resolutionNote: staffNote },
    );
    if (!wasCancelled) throw accountPrivacyErrors.requestAlreadyResolved();
    await sendClosureRequestDeclinedEmail(user.email, requestId, staffNote);
    return user.id;
  },
};
