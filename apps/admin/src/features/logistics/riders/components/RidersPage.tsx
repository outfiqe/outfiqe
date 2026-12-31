import { RecordList, RecordToolbar } from "@outfiqe/components";
import { Button } from "@outfiqe/design-system";
import { useState } from "react";

import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { useRecordSearch } from "@/lib/useRecordSearch";

import { HubPicker } from "../../components/HubPicker";
import { NoOpenHubsNotice } from "../../components/NoOpenHubsNotice";
import { useSelectedHub } from "../../hooks/useSelectedHub";
import { useInfiniteRiders } from "../hooks/useInfiniteRiders";
import { InviteRiderModal } from "./InviteRiderModal";
import { PendingRiderInvites } from "./PendingRiderInvites";
import { RiderCard } from "./RiderCard";

const RIDER_NOUN = { singular: "rider", plural: "riders" };

export const RidersPage = () => {
  const { canUse } = usePlatformPermissions();
  const canManageRiders = canUse(PLATFORM_MANAGE_PERMISSION.LOGISTICS);
  const { openHubs, selectedHub, selectHub, isLoadingHubs, hasHubsError, retryHubs } =
    useSelectedHub();
  const { searchText, setSearchText, searchTerm } = useRecordSearch();
  const ridersQuery = useInfiniteRiders(selectedHub?.id ?? null, searchTerm);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const riders = ridersQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const isLoading = isLoadingHubs || (selectedHub !== null && ridersQuery.isPending);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Riders</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            The people who collect bags from brands. Invite them, check IDs in person and manage
            their access.
          </p>
        </div>
        {canManageRiders && selectedHub && (
          <Button type="button" onClick={() => setIsInviteOpen(true)}>
            Invite rider
          </Button>
        )}
      </div>

      {!isLoadingHubs && !selectedHub && (
        <NoOpenHubsNotice hasHubsError={hasHubsError} onRetry={retryHubs} />
      )}
      {selectedHub && (
        <HubPicker openHubs={openHubs} selectedHubId={selectedHub.id} onSelectHub={selectHub} />
      )}

      <PendingRiderInvites />

      {selectedHub && (
        <RecordToolbar
          search={{
            value: searchText,
            onValueChange: setSearchText,
            label: "Search riders",
            placeholder: "Search by name, phone or vehicle number",
          }}
        />
      )}

      {(isLoading || selectedHub) && (
        <RecordList
          label="Riders"
          noun={RIDER_NOUN}
          records={riders}
          isLoading={isLoading}
          errorMessage={ridersQuery.isError ? "We couldn't load the riders." : null}
          onRetry={() => void ridersQuery.refetch()}
          emptyMessage={
            searchTerm
              ? `No riders at this hub match "${searchTerm}".`
              : "No riders at this hub yet."
          }
          hasMore={ridersQuery.hasNextPage}
          isLoadingMore={ridersQuery.isFetchingNextPage}
          onLoadMore={() => void ridersQuery.fetchNextPage()}
          renderRecord={(rider) => <RiderCard rider={rider} canManage={canManageRiders} />}
        />
      )}

      {isInviteOpen && selectedHub && (
        <InviteRiderModal hub={selectedHub} onClose={() => setIsInviteOpen(false)} />
      )}
    </div>
  );
};
