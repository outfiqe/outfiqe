import { useQuery } from "@tanstack/react-query";

import { brandOrdersApi } from "../api/brandOrdersApi";

export const brandShipmentQueryKey = (groupId: string) => ["brand-shipment", groupId] as const;

export const useBrandShipment = (groupId: string) =>
  useQuery({
    queryKey: brandShipmentQueryKey(groupId),
    queryFn: () => brandOrdersApi.get(groupId),
  });
