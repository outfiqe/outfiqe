import { useQuery } from "@tanstack/react-query";

import { crmTicketsApi, type TicketScopeParams } from "../api/ticketsApi";
import { TICKETS_QUERY_KEY } from "../constants/ticketQueryKeys";

export const useTicketCounts = (scope: TicketScopeParams) =>
  useQuery({
    queryKey: [...TICKETS_QUERY_KEY, "counts", scope],
    queryFn: () => crmTicketsApi.countTickets(scope),
  });
