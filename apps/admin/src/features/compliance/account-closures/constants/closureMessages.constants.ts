import type { AccountClosureBlocker } from "@outfiqe/types";

export const CLOSURE_BLOCKED_CODE = "CLOSURE_BLOCKED";

export const CLOSURE_BLOCKER_LABELS: Record<AccountClosureBlocker, string> = {
  OPEN_ORDERS: "They have orders that aren't delivered or cancelled yet.",
  RECENT_DELIVERIES: "An order reached them recently and is still inside its return window.",
  UNSETTLED_REFUNDS: "A refund to them is still being processed.",
  OPEN_DELIVERY_DISPUTES: "A report that a parcel didn't arrive is still open.",
  OPEN_OUTFIT_OFFERS: "They have outfit offers still in progress.",
  EARNINGS_PENDING: "Some of their earnings aren't available yet.",
  WITHDRAWAL_IN_PROGRESS: "A withdrawal is still being processed in the finance queue.",
  BALANCE_TO_WITHDRAW: "They are still owed a balance. Use Pay out balance first.",
  ACTIVE_DELIVERY_TASKS: "They still have deliveries to finish.",
  BANK_ACCOUNT_NEEDED: "They have no verified bank account to pay their balance into.",
  BRAND_ORDERS_OPEN:
    "Their brand has orders that aren't delivered yet, are still inside the return window, or have an open refund or delivery report.",
  BRAND_EARNINGS_PENDING: "Some of their brand's earnings aren't available yet.",
  BRAND_BALANCE_TO_WITHDRAW:
    "Their brand still has a balance to withdraw. It has to be withdrawn before closing.",
  BRAND_WITHDRAWAL_IN_PROGRESS:
    "A withdrawal for their brand is still being processed in the finance queue.",
};

export const FINAL_PAYOUT_ERROR_MESSAGES: Record<string, string> = {
  CLOSURE_REQUEST_NOT_FOUND: "This closure request no longer exists. Refresh the list.",
  CLOSURE_REQUEST_ALREADY_RESOLVED: "This request was already completed or cancelled.",
  FINAL_PAYOUT_EARNINGS_PENDING:
    "Some of their earnings aren't available yet. Try again once they are.",
  FINAL_PAYOUT_WITHDRAWAL_OPEN: "A withdrawal is already open for this person.",
  FINAL_PAYOUT_NO_BALANCE: "There is no balance left to pay out.",
  FINAL_PAYOUT_NO_BANK_ACCOUNT:
    "They have no verified bank account yet. Ask them to add one before paying out.",
  FINAL_PAYOUT_ACCOUNT_RESTRICTED:
    "This account is suspended or banned, so no payout can be made until that ends.",
  FINAL_PAYOUT_BALANCE_WITHDRAWABLE:
    "This balance is above the withdrawal minimum. They withdraw it themselves.",
  FINAL_PAYOUT_CONFLICT: "The balance just changed. Refresh the list and try again.",
};
