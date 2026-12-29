import { useInfiniteCursorPage } from "@outfiqe/hooks";

import { withdrawRequestsApi } from "../api/withdrawRequestsApi";
import type { WithdrawRequestStatusValue } from "../api/withdrawRequestsSchemas";
import { WITHDRAW_REQUESTS_QUERY_KEY } from "../constants/withdrawRequestsQueryKeys";

export const useInfiniteWithdrawRequests = (
  status: WithdrawRequestStatusValue,
  searchTerm: string,
) => {
  return useInfiniteCursorPage([...WITHDRAW_REQUESTS_QUERY_KEY, status, searchTerm], (cursor) =>
    withdrawRequestsApi.list(status, { searchTerm, cursor }),
  );
};
