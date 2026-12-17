import { useInfiniteCursorPage } from "@outfiqe/hooks";

import { brandOrdersApi } from "../api/brandOrdersApi";

export const BRAND_SHIPMENTS_QUERY_KEY = ["brand-shipments"] as const;

export const useBrandShipments = (search: string) =>
  useInfiniteCursorPage([...BRAND_SHIPMENTS_QUERY_KEY, search], (cursor) =>
    brandOrdersApi.list(search || undefined, cursor),
  );
