import { useQuery } from "@tanstack/react-query";

import { locationsApi } from "../api/locationsApi";
import { LOCATION_QUERY_KEY, ROOT_LOCATION_PARENT_KEY } from "../constants/location.constants";

export const locationChildrenQueryKey = (parentId: string | null) => [
  LOCATION_QUERY_KEY,
  "children",
  parentId ?? ROOT_LOCATION_PARENT_KEY,
];

export const useLocationChildren = (parentId: string | null) =>
  useQuery({
    queryKey: locationChildrenQueryKey(parentId),
    queryFn: () => locationsApi.listChildren(parentId),
  });
