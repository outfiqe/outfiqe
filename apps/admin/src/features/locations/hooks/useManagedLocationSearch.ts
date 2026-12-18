import { useQuery } from "@tanstack/react-query";

import { locationsApi } from "../api/locationsApi";
import { LOCATION_QUERY_KEY, ROOT_LOCATION_PARENT_KEY } from "../constants/location.constants";

export const useManagedLocationSearch = (
  query: string,
  provinceId: string | null,
  enabled: boolean,
) =>
  useQuery({
    queryKey: [LOCATION_QUERY_KEY, "managed-search", provinceId ?? ROOT_LOCATION_PARENT_KEY, query],
    queryFn: () => locationsApi.searchManaged(query, provinceId),
    enabled,
  });
