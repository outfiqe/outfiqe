import type { StatusDescription } from "@outfiqe/components";

import type { UnavailableItemStatus } from "../api/unavailableItemsSchemas";

export const UNAVAILABLE_ITEM_STATUS_DESCRIPTION: Record<UnavailableItemStatus, StatusDescription> =
  {
    PENDING: { label: "To review", tone: "neutral" },
    APPROVED: { label: "Approved", tone: "positive" },
    REJECTED: { label: "Rejected", tone: "negative" },
  };

export const UNAVAILABLE_ITEMS_QUERY_KEY = ["admin-unavailable-items"] as const;

export const REJECTION_NOTE_MIN_LENGTH = 3;
