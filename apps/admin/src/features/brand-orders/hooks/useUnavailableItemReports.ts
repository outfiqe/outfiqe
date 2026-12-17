import { useQuery } from "@tanstack/react-query";

import { brandOrdersApi } from "../api/brandOrdersApi";

export const useUnavailableItemReports = (groupId: string) =>
  useQuery({
    queryKey: ["brand-unavailable", groupId],
    queryFn: () => brandOrdersApi.listUnavailableReports(groupId),
  });
