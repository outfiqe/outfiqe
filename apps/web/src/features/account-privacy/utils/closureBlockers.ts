import type { AccountClosureBlocker } from "@outfiqe/types";
import { RETURN_WINDOW_DAYS } from "@outfiqe/utils";

export const CLOSURE_BLOCKED_CODE = "CLOSURE_BLOCKED";

export type ClosureBlockerLink = { href: string; label: string };

export type ClosureBlocker = {
  reason: AccountClosureBlocker;
  message: string;
  link: ClosureBlockerLink | null;
};

const EARNINGS_LINK: ClosureBlockerLink = { href: "/earnings", label: "See your earnings" };
const WITHDRAW_LINK: ClosureBlockerLink = { href: "/withdraw", label: "Go to withdrawals" };
const ADD_BANK_ACCOUNT_LINK: ClosureBlockerLink = {
  href: "/withdraw",
  label: "Add a bank account",
};
const DELIVERY_TASKS_LINK: ClosureBlockerLink = { href: "/rider", label: "See your deliveries" };

const CLOSURE_BLOCKERS: Record<
  AccountClosureBlocker,
  { message: string; link: ClosureBlockerLink | null }
> = {
  OPEN_ORDERS: {
    message: "You have orders that haven't been delivered or cancelled yet.",
    link: null,
  },
  RECENT_DELIVERIES: {
    message: `An order reached you in the last ${RETURN_WINDOW_DAYS} days. You can close your account once its return window has passed.`,
    link: null,
  },
  UNSETTLED_REFUNDS: { message: "A refund to you is still being processed.", link: null },
  OPEN_DELIVERY_DISPUTES: {
    message: "A report that a parcel didn't arrive is still being looked into.",
    link: null,
  },
  OPEN_OUTFIT_OFFERS: { message: "You have outfit offers that are still in progress.", link: null },
  EARNINGS_PENDING: {
    message:
      "Some of your earnings aren't available yet. Once they are, withdraw them and then close your account.",
    link: EARNINGS_LINK,
  },
  WITHDRAWAL_IN_PROGRESS: {
    message:
      "A withdrawal is still being processed. You can close your account once it has been paid.",
    link: WITHDRAW_LINK,
  },
  BALANCE_TO_WITHDRAW: {
    message:
      "You still have a balance to withdraw. Withdraw it to your bank account, then close your account.",
    link: WITHDRAW_LINK,
  },
  ACTIVE_DELIVERY_TASKS: {
    message: "You still have deliveries to finish. Complete them before closing your account.",
    link: DELIVERY_TASKS_LINK,
  },
  BANK_ACCOUNT_NEEDED: {
    message: "Add and verify a bank account so we can pay out what you are owed.",
    link: ADD_BANK_ACCOUNT_LINK,
  },
  BRAND_ORDERS_OPEN: {
    message: "Your brand still has orders that aren't finished, returned or refunded yet.",
    link: null,
  },
  BRAND_EARNINGS_PENDING: {
    message: "Some of your brand's earnings aren't available yet.",
    link: null,
  },
  BRAND_BALANCE_TO_WITHDRAW: {
    message: "Your brand still has a balance to withdraw.",
    link: null,
  },
  BRAND_WITHDRAWAL_IN_PROGRESS: {
    message: "A withdrawal for your brand is still being processed.",
    link: null,
  },
};

const isClosureBlocker = (reason: unknown): reason is AccountClosureBlocker =>
  typeof reason === "string" && Object.hasOwn(CLOSURE_BLOCKERS, reason);

export const readClosureBlockers = (details: unknown): ClosureBlocker[] => {
  if (typeof details !== "object" || details === null || !("reasons" in details)) return [];
  const { reasons } = details;
  if (!Array.isArray(reasons)) return [];
  return reasons
    .filter(isClosureBlocker)
    .map((reason) => ({ reason, ...CLOSURE_BLOCKERS[reason] }));
};
