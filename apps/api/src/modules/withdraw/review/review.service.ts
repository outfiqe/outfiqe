import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { DomainEvents, eventBus } from "#events/event-bus.js";
import { Prisma } from "#generated/prisma/client.js";
import { WithdrawRequestSource, WithdrawRequestStatus } from "#generated/prisma/enums.js";
import { buildCursorPage } from "#lib/pagination.utils.js";
import { isTransactionConflictError } from "#lib/prisma.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { accountClosurePayoutService } from "#modules/account-privacy/account-closure.payout.js";
import { closurePayoutNoticeService } from "#modules/account-privacy/closure-payout-notice.js";
import { bankAccountRepository } from "#modules/bank-accounts/bank-account.repository.js";
import { brandBankAccountRepository } from "#modules/brand-bank-accounts/brand-bank-account.repository.js";
import { brandPayoutRepository } from "#modules/brand-payouts/brand-payout.repository.js";
import { commissionRepository } from "#modules/commissions/commission.repository.js";
import { logisticsRiderPayRepository } from "#modules/logistics/rider-pay/rider-pay.repository.js";
import { outfitOfferRepository } from "#modules/outfit-offers/outfit-offer.repository.js";

import { LEDGER_ROW_KIND } from "../withdraw.constants.js";
import { withdrawErrors } from "../withdraw.errors.js";
import { withdrawRepository } from "../withdraw.repository.js";
import type {
  ApproveWithdrawRequestBody,
  ListAdminWithdrawRequestsQuery,
} from "../withdraw.schemas.js";
import type {
  AdminWithdrawRequestView,
  ClaimedLedgerRows,
  LedgerClaim,
  LedgerRow,
  LedgerRowKind,
  OwnerContext,
  WithdrawRequestRecord,
} from "../withdraw.types.js";
import {
  idsOfKind,
  pickOldestRowsCoveringAmount,
  sumLedgerRows,
  toAdminWithdrawRequestView,
} from "../withdraw.utils.js";

const NOTHING_LEFT_TO_COVER = 0;

const publishWithdrawRequestStatusChanged = async (
  requestRecord: WithdrawRequestRecord,
  adminId: string,
  status: WithdrawRequestStatus,
  rejectionReason: string | null = null,
): Promise<void> => {
  await eventBus.publish(DomainEvents.WITHDRAW_REQUEST_STATUS_CHANGED, {
    requestId: requestRecord.id,
    requestedById: requestRecord.requestedById,
    actorId: adminId,
    status,
    amount: requestRecord.amount,
    rejectionReason,
  });
};

const withKind = <Row extends { id: string; amount: number; createdAt: Date }>(
  rows: Row[],
  kind: LedgerRowKind,
): LedgerRow[] => rows.map(({ id, amount, createdAt }) => ({ id, amount, createdAt, kind }));

const toOwnerContext = ({
  ownerType,
  creatorId,
  brandId,
}: WithdrawRequestRecord): OwnerContext | null => {
  if (ownerType === "CREATOR" && creatorId) return { ownerType, creatorId };
  if (ownerType === "BUSINESS" && brandId) return { ownerType, brandId };
  return null;
};

const listAvailableLedgerRows = async (
  tx: Prisma.TransactionClient,
  owner: OwnerContext,
): Promise<LedgerRow[]> => {
  if (owner.ownerType === "CREATOR") {
    const { creatorId } = owner;
    const [commissionRows, offerPayoutRows, riderEarningRows] = await Promise.all([
      commissionRepository.listAvailableForCreator(tx, creatorId),
      outfitOfferRepository.listAvailablePayoutsForCreator(tx, creatorId),
      logisticsRiderPayRepository.listAvailableForUser(tx, creatorId),
    ]);
    return [
      ...withKind(commissionRows, LEDGER_ROW_KIND.COMMISSION),
      ...withKind(offerPayoutRows, LEDGER_ROW_KIND.OFFER_PAYOUT),
      ...withKind(riderEarningRows, LEDGER_ROW_KIND.RIDER_EARNING),
    ];
  }
  const [payoutRows, buildCommissionRows] = await Promise.all([
    brandPayoutRepository.listAvailableForBrand(tx, owner.brandId),
    commissionRepository.listAvailableForBrand(tx, owner.brandId),
  ]);
  return [
    ...withKind(payoutRows, LEDGER_ROW_KIND.BRAND_PAYOUT),
    ...withKind(buildCommissionRows, LEDGER_ROW_KIND.COMMISSION),
  ];
};

const claimLedgerRows = async (
  tx: Prisma.TransactionClient,
  requestRecord: WithdrawRequestRecord,
): Promise<LedgerClaim | null> => {
  const owner = toOwnerContext(requestRecord);
  if (!owner) return null;
  const [availableRows, unspentClaimedAmount] = await Promise.all([
    listAvailableLedgerRows(tx, owner),
    withdrawRepository.sumUnspentClaimedAmount(owner, tx),
  ]);
  const uncoveredAmount = Math.max(
    NOTHING_LEFT_TO_COVER,
    requestRecord.amount - unspentClaimedAmount,
  );
  const pickedRows = pickOldestRowsCoveringAmount(availableRows, uncoveredAmount);
  if (!pickedRows) return null;

  const claimedRows: ClaimedLedgerRows = {
    brandPayoutIds: idsOfKind(pickedRows, LEDGER_ROW_KIND.BRAND_PAYOUT),
    creatorCommissionIds: idsOfKind(pickedRows, LEDGER_ROW_KIND.COMMISSION),
    outfitOfferIds: idsOfKind(pickedRows, LEDGER_ROW_KIND.OFFER_PAYOUT),
    riderEarningIds: idsOfKind(pickedRows, LEDGER_ROW_KIND.RIDER_EARNING),
  };
  const { brandPayoutIds, creatorCommissionIds, outfitOfferIds, riderEarningIds } = claimedRows;
  const [withdrawnPayoutCount, paidCommissionCount, paidOfferCount, withdrawnEarningCount] =
    await Promise.all([
      brandPayoutRepository.markAvailableAsWithdrawn(tx, brandPayoutIds),
      commissionRepository.markAvailableAsPaid(tx, creatorCommissionIds),
      outfitOfferRepository.markPayoutsPaid(tx, outfitOfferIds),
      logisticsRiderPayRepository.markAvailableAsWithdrawn(tx, riderEarningIds),
    ]);
  const isEveryRowClaimed =
    withdrawnPayoutCount === brandPayoutIds.length &&
    paidCommissionCount === creatorCommissionIds.length &&
    paidOfferCount === outfitOfferIds.length &&
    withdrawnEarningCount === riderEarningIds.length;
  return isEveryRowClaimed ? { claimedRows, claimedAmount: sumLedgerRows(pickedRows) } : null;
};

const payApprovedRequest = (
  requestId: string,
  adminId: string,
  referenceNote: string,
): Promise<WithdrawRequestRecord> =>
  prisma.$transaction(
    async (tx) => {
      const requestRecord = await withdrawRepository.findById(requestId, tx);
      if (!requestRecord) {
        throw withdrawErrors.notFound();
      }
      if (requestRecord.status !== WithdrawRequestStatus.APPROVED) {
        throw new AppError(
          "INVALID_TRANSITION",
          "Only approved requests can be marked paid.",
          HTTP_STATUS.CONFLICT,
        );
      }

      const claim = await claimLedgerRows(tx, requestRecord);
      if (!claim) {
        throw new AppError(
          "INSUFFICIENT_LEDGER_ROWS",
          "Couldn't find enough available ledger rows to cover this amount — reject or adjust instead.",
          HTTP_STATUS.CONFLICT,
        );
      }
      const { claimedRows, claimedAmount } = claim;

      await withdrawRepository.createLedgerEntries(tx, requestId, claimedRows);

      const paid = await withdrawRepository.markPaid(
        requestId,
        adminId,
        referenceNote,
        claimedAmount,
        tx,
      );
      if (!paid) {
        throw new AppError(
          "INVALID_TRANSITION",
          "This request can no longer be marked paid.",
          HTTP_STATUS.CONFLICT,
        );
      }

      return requestRecord;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

const confirmFirstPayoutCrossCheck = async (
  tx: Prisma.TransactionClient,
  requestRecord: WithdrawRequestRecord,
  adminId: string,
  { identityCrossCheckConfirmed }: ApproveWithdrawRequestBody,
): Promise<void> => {
  const bankAccountId = requestRecord.bankAccountId ?? requestRecord.brandBankAccountId;
  if (!bankAccountId) {
    throw new AppError("NOT_FOUND", "This request has no bank account.", HTTP_STATUS.NOT_FOUND);
  }

  const alreadyCrossChecked =
    requestRecord.ownerType === "CREATOR"
      ? (await tx.bankAccount.findUnique({ where: { id: bankAccountId } }))
          ?.firstPayoutCrossCheckedAt
      : (await tx.brandBankAccount.findUnique({ where: { id: bankAccountId } }))
          ?.firstPayoutCrossCheckedAt;

  if (!alreadyCrossChecked && !identityCrossCheckConfirmed) {
    throw new AppError(
      "IDENTITY_CROSS_CHECK_REQUIRED",
      "Confirm the identity/bank-name cross-check before approving this account's first payout.",
      HTTP_STATUS.BAD_REQUEST,
    );
  }

  if (!alreadyCrossChecked) {
    if (requestRecord.ownerType === "CREATOR") {
      await bankAccountRepository.stampFirstPayoutCrossCheck(bankAccountId, adminId, tx);
    } else {
      await brandBankAccountRepository.stampFirstPayoutCrossCheck(bankAccountId, adminId, tx);
    }
  }
};

export const withdrawReviewService = {
  async listAllAdmin(
    query: ListAdminWithdrawRequestsQuery,
  ): Promise<{ items: AdminWithdrawRequestView[]; nextCursor: string | null }> {
    const rows = await withdrawRepository.listAllAdmin(query);
    const { items: pagedRows, nextCursor } = buildCursorPage(rows, query.limit, (row) => row.id);

    return { items: pagedRows.map(toAdminWithdrawRequestView), nextCursor };
  },

  async approve(
    requestId: string,
    adminId: string,
    body: ApproveWithdrawRequestBody,
  ): Promise<void> {
    const { isFinalApproval, requestRecord } = await prisma.$transaction(async (tx) => {
      const requestRecord = await withdrawRepository.findById(requestId, tx);
      if (!requestRecord) {
        throw withdrawErrors.notFound();
      }

      if (
        requestRecord.requiresSecondSignOff &&
        requestRecord.firstApprovedById !== null &&
        requestRecord.firstApprovedById === adminId
      ) {
        throw new AppError(
          "SAME_ADMIN_SIGN_OFF",
          "A second sign-off must come from a different admin.",
          HTTP_STATUS.CONFLICT,
        );
      }

      const isFinalApproval =
        !requestRecord.requiresSecondSignOff || requestRecord.firstApprovedById !== null;

      if (isFinalApproval) await confirmFirstPayoutCrossCheck(tx, requestRecord, adminId, body);

      const transitioned = requestRecord.requiresSecondSignOff
        ? requestRecord.firstApprovedById === null
          ? await withdrawRepository.approveFirstSignOff(requestId, adminId, tx)
          : await withdrawRepository.approveSecondSignOff(requestId, adminId, tx)
        : await withdrawRepository.approveDirect(requestId, adminId, tx);

      if (!transitioned) {
        throw new AppError(
          "INVALID_TRANSITION",
          "This request can no longer be approved from its current state.",
          HTTP_STATUS.CONFLICT,
        );
      }

      return { isFinalApproval, requestRecord };
    });

    if (isFinalApproval) {
      await publishWithdrawRequestStatusChanged(
        requestRecord,
        adminId,
        WithdrawRequestStatus.APPROVED,
      );
    }
  },

  async reject(requestId: string, adminId: string, reason: string): Promise<void> {
    const rejected = await withdrawRepository.reject(requestId, adminId, reason);
    if (!rejected) {
      throw new AppError(
        "INVALID_TRANSITION",
        "This request can no longer be rejected from its current state.",
        HTTP_STATUS.CONFLICT,
      );
    }

    const requestRecord = await withdrawRepository.findById(requestId);
    if (
      requestRecord?.source === WithdrawRequestSource.ACCOUNT_CLOSURE &&
      requestRecord.creatorId
    ) {
      await accountClosurePayoutService.blockPayout(requestRecord.creatorId);
      await closurePayoutNoticeService.notifyRejected(requestRecord);
    }
    if (requestRecord) {
      await publishWithdrawRequestStatusChanged(
        requestRecord,
        adminId,
        WithdrawRequestStatus.REJECTED,
        reason,
      );
    }
  },

  async markPaid(requestId: string, adminId: string, referenceNote: string): Promise<void> {
    let requestRecord: WithdrawRequestRecord;
    try {
      requestRecord = await payApprovedRequest(requestId, adminId, referenceNote);
    } catch (error) {
      if (isTransactionConflictError(error)) {
        throw new AppError(
          "WITHDRAW_REQUEST_CONFLICT",
          "Please try again — something else changed this balance just now.",
          HTTP_STATUS.CONFLICT,
        );
      }
      throw error;
    }

    if (requestRecord.source === WithdrawRequestSource.ACCOUNT_CLOSURE) {
      await closurePayoutNoticeService.notifyPaid(requestRecord);
    }
    await publishWithdrawRequestStatusChanged(requestRecord, adminId, WithdrawRequestStatus.PAID);
  },
};
