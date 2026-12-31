import { formatRupees } from "@outfiqe/utils";
import { millisecondsInDay } from "date-fns/constants";

import { env } from "#config/env.config.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { withdrawRequestReceivedInternalTemplate } from "#email-templates/order.templates.js";
import { Prisma } from "#generated/prisma/client.js";
import { BrandActivityAction, WithdrawRequestStatus } from "#generated/prisma/enums.js";
import { lockAccountAndCheckOpen } from "#lib/account-lock.utils.js";
import { requireBrandOwnership } from "#lib/brand-guard.utils.js";
import { requireCommissionEarner } from "#lib/creator-guard.utils.js";
import { sendEmail } from "#lib/email.utils.js";
import { buildCursorPage } from "#lib/pagination.utils.js";
import { isTransactionConflictError } from "#lib/prisma.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { authErrors } from "#modules/auth/auth.errors.js";
import { bankAccountRepository } from "#modules/bank-accounts/bank-account.repository.js";
import { BRAND_ACTIVITY_TARGET_TYPE } from "#modules/brand-activity/brand-activity.constants.js";
import { brandActivityRepository } from "#modules/brand-activity/brand-activity.repository.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";
import { toAddedField } from "#modules/brand-activity/brand-activity.utils.js";
import { brandBankAccountRepository } from "#modules/brand-bank-accounts/brand-bank-account.repository.js";
import { brandRepository } from "#modules/brands/brand.repository.js";
import { logisticsRiderPayRepository } from "#modules/logistics/rider-pay/rider-pay.repository.js";
import { userRepository } from "#modules/users/user.repository.js";

import { getAvailableLedgerBalance, getPayableBalance } from "../withdraw.balance.js";
import { withdrawRepository } from "../withdraw.repository.js";
import type { CreateWithdrawRequestBody, ListWithdrawRequestsQuery } from "../withdraw.schemas.js";
import type {
  OwnerContext,
  WithdrawEligibilityView,
  WithdrawRequestView,
} from "../withdraw.types.js";
import { toWithdrawRequestView } from "../withdraw.utils.js";
import { computeWithdrawWindow } from "../withdraw.window.utils.js";

const resolveOwner = async (
  actor: BrandActor,
  ownerType: OwnerContext["ownerType"],
): Promise<OwnerContext> => {
  const { userId } = actor;
  if (ownerType === "CREATOR") {
    if (!(await logisticsRiderPayRepository.isContractorRider(userId))) {
      await requireCommissionEarner(userId, "You don't have any commission earnings to withdraw.");
    }
    return { ownerType, creatorId: userId };
  }
  const brandId = await requireBrandOwnership(actor);
  return { ownerType, brandId };
};

const findVerifiedBankAccountLast4 = async (
  owner: OwnerContext,
  bankAccountId: string,
): Promise<string | null> => {
  if (owner.ownerType === "CREATOR") {
    const account = await bankAccountRepository.findById(bankAccountId);
    const isOwnVerifiedAccount =
      !!account && account.userId === owner.creatorId && account.isVerified;
    return isOwnVerifiedAccount ? account.accountNumberLast4 : null;
  }
  const account = await brandBankAccountRepository.findById(bankAccountId);
  const isOwnVerifiedAccount = !!account && account.brandId === owner.brandId && account.isVerified;
  return isOwnVerifiedAccount ? account.accountNumberLast4 : null;
};

const anyVerifiedBankAccountExists = async (owner: OwnerContext): Promise<boolean> => {
  if (owner.ownerType === "CREATOR") {
    const accounts = await bankAccountRepository.listForUser(owner.creatorId);
    return accounts.some((account) => account.isVerified);
  }
  const accounts = await brandBankAccountRepository.listForBrand(owner.brandId);
  return accounts.some((account) => account.isVerified);
};

const getOwnerDisplayName = async (owner: OwnerContext): Promise<string> => {
  if (owner.ownerType === "CREATOR") {
    const user = await userRepository.findById(owner.creatorId);
    return user?.name ?? "Unknown muse";
  }
  const brand = await brandRepository.findById(owner.brandId);
  return brand?.name ?? "Unknown brand";
};

type WithdrawOwner = Awaited<ReturnType<typeof resolveOwner>>;
type WithdrawPolicy = Awaited<ReturnType<typeof withdrawRepository.getOrCreateActivePolicy>>;

const assertWindowOpenWithAttemptsLeft = async (
  tx: Prisma.TransactionClient,
  owner: WithdrawOwner,
  policy: WithdrawPolicy,
): Promise<void> => {
  const window = computeWithdrawWindow(policy);
  if (!window.isOpen) {
    throw new AppError(
      "WINDOW_CLOSED",
      "The withdrawal window isn't open right now.",
      HTTP_STATUS.BAD_REQUEST,
    );
  }

  const attemptsUsed = await withdrawRepository.countRequestsSince(owner, window.windowStart, tx);
  if (attemptsUsed >= policy.maxAttemptsPerWindow) {
    throw new AppError(
      "ATTEMPTS_EXHAUSTED",
      "You've reached the withdrawal limit for this window.",
      HTTP_STATUS.BAD_REQUEST,
    );
  }
};

const assertNotInRejectionCooldown = async (
  tx: Prisma.TransactionClient,
  owner: WithdrawOwner,
  policy: WithdrawPolicy,
): Promise<void> => {
  const mostRecentRejection = await withdrawRepository.findMostRecentRejection(owner, tx);
  if (mostRecentRejection?.reviewedAt && policy.cooldownAfterRejectionDays > 0) {
    const cooldownEndsAt = new Date(
      mostRecentRejection.reviewedAt.getTime() +
        policy.cooldownAfterRejectionDays * millisecondsInDay,
    );
    if (cooldownEndsAt > new Date()) {
      throw new AppError(
        "COOLDOWN_ACTIVE",
        "You're still in the cooldown period after a recent rejection.",
        HTTP_STATUS.BAD_REQUEST,
      );
    }
  }
};

const assertAmountWithinPolicy = (
  { amount, ownerType }: CreateWithdrawRequestBody,
  policy: WithdrawPolicy,
): { isOverSoftCeiling: boolean } => {
  if (amount < policy.minAmount) {
    throw new AppError(
      "AMOUNT_TOO_LOW",
      `The minimum withdrawal amount is ${formatRupees(policy.minAmount)}.`,
      HTTP_STATUS.BAD_REQUEST,
    );
  }

  const isOverSoftCeiling = amount > policy.maxAmount;
  if (isOverSoftCeiling && ownerType === "CREATOR") {
    throw new AppError(
      "AMOUNT_TOO_HIGH",
      `The maximum withdrawal amount is ${formatRupees(policy.maxAmount)}.`,
      HTTP_STATUS.BAD_REQUEST,
    );
  }
  return { isOverSoftCeiling };
};

const assertAmountCoveredByBalance = async (
  tx: Prisma.TransactionClient,
  owner: WithdrawOwner,
  amount: number,
  ledgerAvailable: number,
): Promise<void> => {
  const reserved = await withdrawRepository.sumReservedAmount(owner, tx);
  const availableBalance = ledgerAvailable - reserved;
  if (amount > availableBalance) {
    throw new AppError(
      "INSUFFICIENT_BALANCE",
      "This amount exceeds your available balance.",
      HTTP_STATUS.BAD_REQUEST,
    );
  }
};

export const emailOpsAboutWithdrawRequest = async (
  owner: WithdrawOwner,
  { ownerType, amount }: Pick<CreateWithdrawRequestBody, "ownerType" | "amount">,
): Promise<void> => {
  const ownerName = await getOwnerDisplayName(owner);
  const { subject, html } = withdrawRequestReceivedInternalTemplate({
    ownerName,
    ownerType,
    amount,
    reviewUrl: `${env.ADMIN_URL}/withdraw-requests`,
  });
  void sendEmail({
    to: env.OPS_NOTIFICATION_EMAIL,
    subject,
    body: `${ownerName} requested a withdrawal of ${formatRupees(amount)}.`,
    html,
  });
};

export const withdrawRequestService = {
  async getEligibility(
    actor: BrandActor,
    ownerType: OwnerContext["ownerType"],
  ): Promise<WithdrawEligibilityView> {
    const owner = await resolveOwner(actor, ownerType);
    const policy = await withdrawRepository.getOrCreateActivePolicy(ownerType);
    const window = computeWithdrawWindow(policy);

    const attemptsUsed = await withdrawRepository.countRequestsSince(owner, window.windowStart);
    const attemptsRemaining = Math.max(0, policy.maxAttemptsPerWindow - attemptsUsed);

    const availableBalance = await getPayableBalance(owner);

    const mostRecentRejection = await withdrawRepository.findMostRecentRejection(owner);
    const cooldownEndsAt =
      mostRecentRejection?.reviewedAt && policy.cooldownAfterRejectionDays > 0
        ? new Date(
            mostRecentRejection.reviewedAt.getTime() +
              policy.cooldownAfterRejectionDays * millisecondsInDay,
          )
        : null;
    const cooldownActive = !!cooldownEndsAt && cooldownEndsAt > new Date();

    return {
      windowOpen: window.isOpen,
      nextWindowOpensAt: window.nextWindowOpensAt.toISOString(),
      attemptsUsed,
      attemptsRemaining,
      minAmount: policy.minAmount,
      maxAmount: policy.maxAmount,
      availableBalance,
      hasVerifiedBankAccount: await anyVerifiedBankAccountExists(owner),
      cooldownActive,
      cooldownEndsAt: cooldownEndsAt?.toISOString() ?? null,
    };
  },

  async createRequest(
    actor: BrandActor,
    body: CreateWithdrawRequestBody,
  ): Promise<WithdrawRequestView> {
    const { userId } = actor;
    const owner = await resolveOwner(actor, body.ownerType);

    const bankAccountLast4 = await findVerifiedBankAccountLast4(owner, body.bankAccountId);
    if (bankAccountLast4 === null) {
      throw new AppError(
        "BANK_ACCOUNT_NOT_VERIFIED",
        "Add and verify a bank account before requesting a withdrawal.",
        HTTP_STATUS.BAD_REQUEST,
      );
    }

    const ledgerAvailable = await getAvailableLedgerBalance(owner);

    try {
      const request = await prisma.$transaction(
        async (tx) => {
          if (!(await lockAccountAndCheckOpen(userId, tx))) throw authErrors.accountClosed();
          const policy = await withdrawRepository.getOrCreateActivePolicy(body.ownerType, tx);
          await assertWindowOpenWithAttemptsLeft(tx, owner, policy);
          await assertNotInRejectionCooldown(tx, owner, policy);
          const { isOverSoftCeiling } = assertAmountWithinPolicy(body, policy);
          await assertAmountCoveredByBalance(tx, owner, body.amount, ledgerAvailable);

          const requiresSecondSignOff = isOverSoftCeiling && body.ownerType === "BUSINESS";

          const created = await withdrawRepository.create(tx, {
            owner,
            requestedById: userId,
            bankAccountId: body.bankAccountId,
            amount: body.amount,
            policyId: policy.id,
            status: requiresSecondSignOff
              ? WithdrawRequestStatus.UNDER_REVIEW
              : WithdrawRequestStatus.PENDING,
            requiresSecondSignOff,
          });
          if (owner.ownerType === "BUSINESS") {
            await brandActivityRepository.insert(tx, {
              brandId: owner.brandId,
              actor,
              action: BrandActivityAction.WITHDRAWAL_REQUESTED,
              target: { type: BRAND_ACTIVITY_TARGET_TYPE.WITHDRAWAL, id: created.id },
              changes: {
                amount: toAddedField(body.amount),
                bankAccountLast4: toAddedField(bankAccountLast4),
              },
            });
          }
          return created;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );

      await emailOpsAboutWithdrawRequest(owner, body);

      return toWithdrawRequestView(request);
    } catch (error) {
      if (isTransactionConflictError(error)) {
        throw new AppError(
          "WITHDRAW_REQUEST_CONFLICT",
          "Please try again — something else changed your balance just now.",
          HTTP_STATUS.CONFLICT,
        );
      }
      throw error;
    }
  },

  async listMine(
    actor: BrandActor,
    query: ListWithdrawRequestsQuery,
  ): Promise<{ items: WithdrawRequestView[]; nextCursor: string | null }> {
    const owner = await resolveOwner(actor, query.ownerType);
    const rows = await withdrawRepository.listForOwner(owner, query);
    const { items: pagedRows, nextCursor } = buildCursorPage(rows, query.limit, (row) => row.id);

    return { items: pagedRows.map(toWithdrawRequestView), nextCursor };
  },
};
