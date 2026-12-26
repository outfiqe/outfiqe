import { formatDate, OWNER_HANDOFF_STATUS } from "@outfiqe/utils";

import type { OwnerHandoff } from "../api/organizationsSchemas";

export const toOwnerHandoffBadgeLabel = ({ status, expiresAt }: OwnerHandoff): string => {
  switch (status) {
    case OWNER_HANDOFF_STATUS.AWAITING_OWNER:
      return expiresAt
        ? `Waiting for owner · expires ${formatDate(expiresAt)}`
        : "Waiting for owner";
    case OWNER_HANDOFF_STATUS.HANDOFF_EXPIRED:
      return "Hand-off expired";
    case OWNER_HANDOFF_STATUS.NO_OWNER_INVITED:
      return "No owner yet";
    default: {
      const unhandledStatus: never = status;
      throw new Error(`Unhandled owner hand-off status: ${unhandledStatus}`);
    }
  }
};
