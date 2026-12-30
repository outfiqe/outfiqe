import { useQuery } from "@tanstack/react-query";

import { withdrawRequestsApi } from "../api/withdrawRequestsApi";
import { WITHDRAW_REQUESTS_QUERY_KEY } from "../constants/withdrawRequestsQueryKeys";

export const useWithdrawRequestCounts = (searchTerm: string) =>
  useQuery({
    queryKey: [...WITHDRAW_REQUESTS_QUERY_KEY, "counts", searchTerm],
    queryFn: () => withdrawRequestsApi.countByStatus(searchTerm),
  });
