import { useQuery } from "@tanstack/react-query";

import { shouldRefetchCrmOrganizationOnFocus } from "@/components/AdminSidebar.utils";

import { crmApi } from "../api/crmApi";
import { CRM_ORGANIZATION_STALE_TIME_MS } from "../constants/crmOrganizationQuery";

export const useCrmOrganizationQuery = ({ enabled = true }: { enabled?: boolean } = {}) =>
  useQuery({
    queryKey: ["crm-organization"],
    queryFn: crmApi.getOrganization,
    retry: false,
    staleTime: CRM_ORGANIZATION_STALE_TIME_MS,
    refetchOnWindowFocus: shouldRefetchCrmOrganizationOnFocus,
    enabled,
  });
