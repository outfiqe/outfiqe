import type { AdminAccountClosureRequestView } from "@outfiqe/types";

const ACCOUNT_STATUSES_STILL_PAYABLE_AFTER_CLOSURE = ["CLOSURE_REQUESTED", "ERASURE_PENDING"];

export const canPayOutBalance = ({
  status,
  user,
}: Pick<AdminAccountClosureRequestView, "status" | "user">): boolean =>
  status === "PENDING" ||
  (status === "COMPLETED" &&
    ACCOUNT_STATUSES_STILL_PAYABLE_AFTER_CLOSURE.includes(user.accountStatus));
