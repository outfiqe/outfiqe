import {
  TICKET_STATUSES,
  type TicketStatusCounts,
  type TicketStatusValue,
} from "../api/ticketsSchemas";
import {
  NO_STATUS_FILTER,
  STILL_OPEN_FILTER,
  STILL_OPEN_STATUSES,
  type TicketStatusFilter,
} from "../constants/ticketStatusFilter";

const NO_TICKETS = 0;

const statusesCoveredBy = (statusFilter: TicketStatusFilter): readonly TicketStatusValue[] => {
  if (statusFilter === NO_STATUS_FILTER) return TICKET_STATUSES;
  return statusFilter === STILL_OPEN_FILTER ? STILL_OPEN_STATUSES : [statusFilter];
};

export const countForStatusFilter = (
  statusCounts: TicketStatusCounts | undefined,
  statusFilter: TicketStatusFilter,
): number | undefined =>
  statusCounts &&
  statusesCoveredBy(statusFilter).reduce(
    (total, status) => total + statusCounts[status],
    NO_TICKETS,
  );

export const toStatusParams = (statusFilter: TicketStatusFilter) => {
  if (statusFilter === STILL_OPEN_FILTER) return { activeOnly: "true" } as const;
  return statusFilter ? { status: statusFilter } : {};
};
