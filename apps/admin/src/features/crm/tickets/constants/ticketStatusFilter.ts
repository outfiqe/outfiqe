import type { TicketStatusValue } from "../api/ticketsSchemas";

export const NO_STATUS_FILTER = "";
export const STILL_OPEN_FILTER = "ACTIVE";
export const STILL_OPEN_STATUSES: readonly TicketStatusValue[] = ["OPEN", "IN_PROGRESS"];

export type TicketStatusFilter =
  TicketStatusValue | typeof NO_STATUS_FILTER | typeof STILL_OPEN_FILTER;
