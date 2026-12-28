import type { StatusDescription } from "@outfiqe/components";

import type { AccountStatusValue } from "../api/usersSchemas";

export const ACCOUNT_STATUS_DESCRIPTION: Record<AccountStatusValue, StatusDescription> = {
  ACTIVE: { label: "Active", tone: "success" },
  SUSPENDED: { label: "Suspended", tone: "neutral" },
  BANNED: { label: "Banned", tone: "negative" },
  CLOSURE_REQUESTED: { label: "Closure requested", tone: "neutral" },
  ERASURE_PENDING: { label: "Erasure pending", tone: "neutral" },
  ERASED: { label: "Erased", tone: "neutral" },
};
