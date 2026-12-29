import { useInfiniteCursorPage } from "@outfiqe/hooks";

import { parcelsApi } from "../api/parcelsApi";
import type { ParcelQueue } from "../api/parcelsSchemas";
import { parcelQueueQueryKey } from "../constants/parcelQueryKeys";

export const useInfiniteParcels = (hubId: string | null, queue: ParcelQueue, searchTerm: string) =>
  useInfiniteCursorPage(
    parcelQueueQueryKey(hubId, queue, searchTerm),
    (cursor) => parcelsApi.listParcels(hubId ?? "", queue, { searchTerm, cursor }),
    hubId !== null,
  );
