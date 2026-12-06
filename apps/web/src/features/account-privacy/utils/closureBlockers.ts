import type { AccountClosureBlocker } from "@outfiqe/types";
import { RETURN_WINDOW_DAYS } from "@outfiqe/utils";

export const CLOSURE_BLOCKED_CODE = "CLOSURE_BLOCKED";

const CLOSURE_BLOCKER_MESSAGES: Record<AccountClosureBlocker, string> = {
  OPEN_ORDERS: "You have orders that haven't been delivered or cancelled yet.",
  RECENT_DELIVERIES: `An order reached you in the last ${RETURN_WINDOW_DAYS} days. You can close your account once its return window has passed.`,
  UNSETTLED_REFUNDS: "A refund to you is still being processed.",
  OPEN_DELIVERY_DISPUTES: "A report that a parcel didn't arrive is still being looked into.",
  OPEN_OUTFIT_OFFERS: "You have outfit offers that are still in progress.",
  PAYOUT_ACCOUNT_NEEDED:
    "You have earnings that haven't been paid out. Add a verified bank account in your wallet so we can pay you.",
};

const isClosureBlocker = (reason: unknown): reason is AccountClosureBlocker =>
  typeof reason === "string" && Object.hasOwn(CLOSURE_BLOCKER_MESSAGES, reason);

export const readClosureBlockerMessages = (details: unknown): string[] => {
  if (typeof details !== "object" || details === null || !("reasons" in details)) return [];
  const { reasons } = details;
  if (!Array.isArray(reasons)) return [];
  return reasons.filter(isClosureBlocker).map((reason) => CLOSURE_BLOCKER_MESSAGES[reason]);
};
