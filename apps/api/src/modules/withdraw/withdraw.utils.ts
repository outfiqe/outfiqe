import type {
  AdminWithdrawRequestView,
  LedgerRow,
  LedgerRowKind,
  WithdrawPolicyRecord,
  WithdrawPolicyView,
  WithdrawRequestRecord,
  WithdrawRequestView,
} from "./withdraw.types.js";
import type { WithdrawWindowBounds } from "./withdraw.window.utils.js";

export const toWithdrawPolicyView = (
  policy: WithdrawPolicyRecord,
  window: WithdrawWindowBounds,
): WithdrawPolicyView => ({
  ownerType: policy.ownerType,
  minAmount: policy.minAmount,
  maxAmount: policy.maxAmount,
  windowType: policy.windowType,
  windowValue: policy.windowValue,
  maxAttemptsPerWindow: policy.maxAttemptsPerWindow,
  cooldownAfterRejectionDays: policy.cooldownAfterRejectionDays,
  processingNoteText: policy.processingNoteText,
  nextWindowOpensAt: window.nextWindowOpensAt.toISOString(),
});

export const toWithdrawRequestView = (request: WithdrawRequestRecord): WithdrawRequestView => ({
  id: request.id,
  ownerType: request.ownerType,
  amount: request.amount,
  source: request.source,
  status: request.status,
  rejectionReason: request.rejectionReason,
  referenceNote: request.referenceNote,
  requiresSecondSignOff: request.requiresSecondSignOff,
  createdAt: request.createdAt.toISOString(),
  reviewedAt: request.reviewedAt?.toISOString() ?? null,
  paidAt: request.paidAt?.toISOString() ?? null,
});

type AdminWithdrawRequestRow = WithdrawRequestRecord & {
  creator: { name: string } | null;
  brand: { name: string } | null;
  bankAccount: { accountNumberLast4: string; qrCodeImageUrl: string | null } | null;
  brandBankAccount: { accountNumberLast4: string; qrCodeImageUrl: string | null } | null;
};

const EMPTY_TOTAL = 0;

export const pickOldestRowsCoveringAmount = (
  rows: readonly LedgerRow[],
  amount: number,
): LedgerRow[] | null => {
  const oldestFirst = [...rows].sort(
    (first, second) => first.createdAt.getTime() - second.createdAt.getTime(),
  );
  const picked: LedgerRow[] = [];
  let runningTotal = EMPTY_TOTAL;
  for (const row of oldestFirst) {
    if (runningTotal >= amount) break;
    picked.push(row);
    runningTotal += row.amount;
  }
  return runningTotal >= amount ? picked : null;
};

export const sumLedgerRows = (rows: readonly LedgerRow[]): number =>
  rows.reduce((total, row) => total + row.amount, EMPTY_TOTAL);

export const idsOfKind = (rows: readonly LedgerRow[], kind: LedgerRowKind): string[] =>
  rows.filter((row) => row.kind === kind).map(({ id }) => id);

export const toAdminWithdrawRequestView = (
  row: AdminWithdrawRequestRow,
): AdminWithdrawRequestView => ({
  ...toWithdrawRequestView(row),
  ownerName: row.creator?.name ?? row.brand?.name ?? "Unknown",
  bankAccountId: row.bankAccountId ?? row.brandBankAccountId ?? "",
  bankAccountLast4:
    row.bankAccount?.accountNumberLast4 ?? row.brandBankAccount?.accountNumberLast4 ?? "----",
  qrCodeImageUrl: row.bankAccount?.qrCodeImageUrl ?? row.brandBankAccount?.qrCodeImageUrl ?? null,
  firstApprovedById: row.firstApprovedById,
});
