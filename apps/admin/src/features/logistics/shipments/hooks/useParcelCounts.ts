import { useQuery } from "@tanstack/react-query";

import { parcelsApi } from "../api/parcelsApi";
import { parcelCountsQueryKey } from "../constants/parcelQueryKeys";

export const useParcelCounts = (hubId: string | null, searchTerm: string) =>
  useQuery({
    queryKey: parcelCountsQueryKey(hubId, searchTerm),
    queryFn: () => parcelsApi.countParcels(hubId ?? "", searchTerm),
    enabled: hubId !== null,
  });
