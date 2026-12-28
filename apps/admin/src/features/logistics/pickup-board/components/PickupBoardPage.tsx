import { RecordList } from "@outfiqe/components";

import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";

import { HubPicker } from "../../components/HubPicker";
import { NoOpenHubsNotice } from "../../components/NoOpenHubsNotice";
import { useSelectedHub } from "../../hooks/useSelectedHub";
import { useInfinitePickupBoard } from "../hooks/useInfinitePickupBoard";
import { PickupLocationCard } from "./PickupLocationCard";
import { RiderTasksSection } from "./RiderTasksSection";

const PICKUP_LOCATION_NOUN = { singular: "pickup location", plural: "pickup locations" };

export const PickupBoardPage = () => {
  const { canUse } = usePlatformPermissions();
  const canManageRounds = canUse(PLATFORM_MANAGE_PERMISSION.LOGISTICS);
  const { openHubs, selectedHub, selectHub, isLoadingHubs, hasHubsError, retryHubs } =
    useSelectedHub();
  const boardQuery = useInfinitePickupBoard(selectedHub?.id ?? null);
  const locations = boardQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const isLoading = isLoadingHubs || (selectedHub !== null && boardQuery.isPending);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Pickup board</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Bags brands have marked ready. Pick the bags at a location and give them to a rider.
        </p>
      </div>

      {!isLoadingHubs && !selectedHub && (
        <NoOpenHubsNotice hasHubsError={hasHubsError} onRetry={retryHubs} />
      )}
      {selectedHub && (
        <HubPicker openHubs={openHubs} selectedHubId={selectedHub.id} onSelectHub={selectHub} />
      )}

      <section aria-labelledby="waiting-pickups-heading" className="space-y-3">
        <h2 id="waiting-pickups-heading" className="text-lg font-semibold text-foreground">
          Waiting for a rider
        </h2>

        {(isLoading || selectedHub) && (
          <RecordList
            label="Pickup locations waiting for a rider"
            noun={PICKUP_LOCATION_NOUN}
            records={locations.map((location) => ({
              ...location,
              id: location.pickupLocationId,
            }))}
            isLoading={isLoading}
            errorMessage={boardQuery.isError ? "We couldn't load the pickup board." : null}
            onRetry={() => void boardQuery.refetch()}
            emptyMessage="Nothing waiting. Every ready bag already has a rider."
            hasMore={boardQuery.hasNextPage}
            isLoadingMore={boardQuery.isFetchingNextPage}
            onLoadMore={() => void boardQuery.fetchNextPage()}
            renderRecord={(location) =>
              selectedHub && (
                <PickupLocationCard
                  hub={selectedHub}
                  location={location}
                  canManage={canManageRounds}
                />
              )
            }
          />
        )}
      </section>

      {selectedHub && <RiderTasksSection hubId={selectedHub.id} canManage={canManageRounds} />}
    </div>
  );
};
