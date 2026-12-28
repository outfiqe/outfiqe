import { RecordList, RecordRow } from "@outfiqe/components";
import { formatDateTime } from "@outfiqe/utils";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";

import { HubPicker } from "../../components/HubPicker";
import { NoOpenHubsNotice } from "../../components/NoOpenHubsNotice";
import { useSelectedHub } from "../../hooks/useSelectedHub";
import { useInfiniteBagTagBatches } from "../hooks/useInfiniteBagTagBatches";
import { CreateBagTagBatchForm } from "./CreateBagTagBatchForm";

const BATCH_NOUN = { singular: "sticker batch", plural: "sticker batches" };

export const BagTagsPage = () => {
  const { canUse } = usePlatformPermissions();
  const canManageStickers = canUse(PLATFORM_MANAGE_PERMISSION.LOGISTICS);
  const { openHubs, selectedHub, selectHub, isLoadingHubs, hasHubsError, retryHubs } =
    useSelectedHub();
  const batchesQuery = useInfiniteBagTagBatches(selectedHub?.id ?? null);
  const batches = batchesQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const isLoading = isLoadingHubs || (selectedHub !== null && batchesQuery.isPending);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Bag stickers</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Print sheets of QR stickers for the hub. Each sticker goes on one bag when it&apos;s
          checked in.
        </p>
      </div>

      {!isLoadingHubs && !selectedHub && (
        <NoOpenHubsNotice hasHubsError={hasHubsError} onRetry={retryHubs} />
      )}
      {selectedHub && (
        <HubPicker openHubs={openHubs} selectedHubId={selectedHub.id} onSelectHub={selectHub} />
      )}
      {selectedHub && canManageStickers && <CreateBagTagBatchForm hubId={selectedHub.id} />}

      {(isLoading || selectedHub) && (
        <RecordList
          label="Sticker batches"
          noun={BATCH_NOUN}
          records={batches}
          isLoading={isLoading}
          errorMessage={batchesQuery.isError ? "We couldn't load the sticker batches." : null}
          onRetry={() => void batchesQuery.refetch()}
          emptyMessage="No sticker batches for this hub yet."
          hasMore={batchesQuery.hasNextPage}
          isLoadingMore={batchesQuery.isFetchingNextPage}
          onLoadMore={() => void batchesQuery.fetchNextPage()}
          renderRecord={({ id, tagCount, usedTagCount, createdAt }) => (
            <RecordRow
              href={`/logistics/bag-tags/${id}`}
              LinkComponent={brandPlatformComponents.LinkComponent}
              title={`${tagCount} stickers · ${usedTagCount} used`}
              details={`Made ${formatDateTime(createdAt)}`}
            />
          )}
        />
      )}
    </div>
  );
};
