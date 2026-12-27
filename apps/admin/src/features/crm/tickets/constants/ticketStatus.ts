import type { StatusDescription } from "@outfiqe/components";

import type { TicketStatusValue } from "../api/ticketsSchemas";

export const TICKET_STATUS_DESCRIPTION: Record<TicketStatusValue, StatusDescription> = {
  OPEN: { label: "Open", tone: "negative" },
  IN_PROGRESS: { label: "In progress", tone: "neutral" },
  RESOLVED: { label: "Resolved", tone: "positive" },
  CLOSED: { label: "Closed", tone: "positive" },
};
