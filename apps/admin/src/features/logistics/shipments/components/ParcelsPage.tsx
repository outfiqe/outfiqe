import { RecordFilterChips, RecordList, RecordToolbar } from "@outfiqe/components";

import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { useRecordSearch } from "@/lib/useRecordSearch";
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { HubPicker } from "../../components/HubPicker";
import { NoOpenHubsNotice } from "../../components/NoOpenHubsNotice";
import { useSelectedHub } from "../../hooks/useSelectedHub";
import { PARCEL_QUEUES, type ParcelQueue } from "../api/parcelsSchemas";
import { PARCEL_QUEUE_LABELS } from "../constants/parcelLabels";
import { useInfiniteParcels } from "../hooks/useInfiniteParcels";
import { useParcelCounts } from "../hooks/useParcelCounts";
import { ParcelCard } from "./ParcelCard";

const [DEFAULT_QUEUE] = PARCEL_QUEUES;
const PARCEL_QUEUE_FILTER = oneOfFilter<ParcelQueue>([...PARCEL_QUEUES], DEFAULT_QUEUE);
const PARCEL_NOUN = { singular: "parcel", plural: "parcels" };

const EMPTY_QUEUE_MESSAGES: Record<ParcelQueue, string> = {
  TO_BOOK: "Every packed parcel is booked.",
  TO_HAND_OVER: "Nothing waiting for a partner to collect.",
  WITH_PARTNER: "No parcels are out with partners.",
  FINISHED: "No finished parcels yet.",
};

export const ParcelsPage = () => {
  const { canUse } = usePlatformPermissions();
  const canManage = canUse(PLATFORM_MANAGE_PERMISSION.LOGISTICS);
  const [queue, setQueue] = useSearchFilter("queue", PARCEL_QUEUE_FILTER);
  const { searchText, setSearchText, searchTerm } = useRecordSearch();
  const { openHubs, selectedHub, selectHub, isLoadingHubs, hasHubsError, retryHubs } =
    useSelectedHub();
  const parcelsQuery = useInfiniteParcels(selectedHub?.id ?? null, queue, searchTerm);
  const { data: queueCounts } = useParcelCounts(selectedHub?.id ?? null, searchTerm);
  const queueFilterOptions = PARCEL_QUEUES.map((filterQueue) => ({
    value: filterQueue,
    label: PARCEL_QUEUE_LABELS[filterQueue],
    count: queueCounts?.[filterQueue],
  }));
  const parcels = parcelsQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const isLoading = isLoadingHubs || (selectedHub !== null && parcelsQuery.isPending);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Parcels</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Book packed parcels with a partner, print labels and follow them to the customer.
        </p>
      </div>

      {!isLoadingHubs && !selectedHub && (
        <NoOpenHubsNotice hasHubsError={hasHubsError} onRetry={retryHubs} />
      )}
      {selectedHub && (
        <HubPicker openHubs={openHubs} selectedHubId={selectedHub.id} onSelectHub={selectHub} />
      )}

      <RecordToolbar
        search={{
          value: searchText,
          onValueChange: setSearchText,
          label: "Search parcels",
          placeholder: "Parcel code or number, order number or recipient",
        }}
      >
        <RecordFilterChips
          label="Filter by queue"
          options={queueFilterOptions}
          value={queue}
          onChange={setQueue}
        />
      </RecordToolbar>

      {(isLoading || selectedHub) && (
        <RecordList
          label="Parcels"
          noun={PARCEL_NOUN}
          records={parcels.map((parcel) => ({ ...parcel, id: parcel.shipmentId }))}
          isLoading={isLoading}
          errorMessage={parcelsQuery.isError ? "We couldn't load these parcels." : null}
          onRetry={() => void parcelsQuery.refetch()}
          emptyMessage={
            searchTerm ? `No parcels match "${searchTerm}".` : EMPTY_QUEUE_MESSAGES[queue]
          }
          hasMore={parcelsQuery.hasNextPage}
          isLoadingMore={parcelsQuery.isFetchingNextPage}
          onLoadMore={() => void parcelsQuery.fetchNextPage()}
          renderRecord={(parcel) => <ParcelCard parcel={parcel} canManage={canManage} />}
        />
      )}
    </div>
  );
};
