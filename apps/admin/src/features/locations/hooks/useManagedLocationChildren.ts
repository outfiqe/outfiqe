import { queryOptions, useQuery } from "@tanstack/react-query";

import { locationsApi } from "../api/locationsApi";
import { LOCATION_QUERY_KEY, ROOT_LOCATION_PARENT_KEY } from "../constants/location.constants";

export const managedLocationChildrenQueryOptions = (parentId: string | null) =>
  queryOptions({
    queryKey: [LOCATION_QUERY_KEY, "managed-children", parentId ?? ROOT_LOCATION_PARENT_KEY],
    queryFn: () => locationsApi.listManagedChildren(parentId),
  });

export const useManagedLocationChildren = (parentId: string | null) =>
  useQuery(managedLocationChildrenQueryOptions(parentId));
