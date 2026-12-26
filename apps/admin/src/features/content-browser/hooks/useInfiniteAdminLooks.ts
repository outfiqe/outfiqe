import { useInfiniteCursorPage } from "@outfiqe/hooks";

import { contentBrowserApi } from "../api/contentBrowserApi";
import type { LookDiscoveryStatusValue } from "../api/contentBrowserSchemas";

export const useInfiniteAdminLooks = (
  q: string,
  discoveryStatus: LookDiscoveryStatusValue | undefined,
) => {
  return useInfiniteCursorPage(
    ["content-browser", "looks", q, discoveryStatus ?? "all"],
    (cursor) => contentBrowserApi.listLooks(q, discoveryStatus, cursor),
  );
};
