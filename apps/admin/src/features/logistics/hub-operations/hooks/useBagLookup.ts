import { useQuery } from "@tanstack/react-query";

import { hubOperationsApi } from "../api/hubOperationsApi";
import { bagLookupQueryKey } from "../constants/hubOperationQueryKeys";

export const useBagLookup = (hubId: string | null, bagCode: string | null) =>
  useQuery({
    queryKey: bagLookupQueryKey(hubId, bagCode),
    queryFn: () => hubOperationsApi.lookUpBag(hubId ?? "", bagCode ?? ""),
    enabled: hubId !== null && bagCode !== null,
    retry: false,
  });
