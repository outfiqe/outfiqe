import { useQuery } from "@tanstack/react-query";

import { locationsApi } from "../api/locationsApi";
import { LOCATION_QUERY_KEY } from "../constants/location.constants";

export const useLocationSearch = (query: string, enabled: boolean) =>
  useQuery({
    queryKey: [LOCATION_QUERY_KEY, "search", query],
    queryFn: () => locationsApi.search(query),
    enabled,
  });
