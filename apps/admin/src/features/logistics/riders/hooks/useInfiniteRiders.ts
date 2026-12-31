import { useInfiniteCursorPage } from "@outfiqe/hooks";

import { ridersApi } from "../api/ridersApi";
import { ridersForHubQueryKey } from "../constants/riderQueryKeys";

export const useInfiniteRiders = (hubId: string | null, searchTerm: string) =>
  useInfiniteCursorPage(
    ridersForHubQueryKey(hubId ?? "", searchTerm),
    (cursor) => ridersApi.list(hubId ?? "", searchTerm, cursor),
    hubId !== null,
  );
