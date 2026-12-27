import { RecordList } from "@outfiqe/components";
import { useState } from "react";

import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";

import { HubPicker } from "../../components/HubPicker";
import { NoOpenHubsNotice } from "../../components/NoOpenHubsNotice";
import { useSelectedHub } from "../../hooks/useSelectedHub";
import { useBagLookup } from "../hooks/useBagLookup";
import { useInfiniteOrdersToPack } from "../hooks/useInfiniteOrdersToPack";
import { BagScanner } from "./BagScanner";
import { OrderToPackCard } from "./OrderToPackCard";
import { ScannedBagResult } from "./ScannedBagResult";

const NO_ORDERS = 0;
const ORDER_TO_PACK_NOUN = { singular: "order to pack", plural: "orders to pack" };

export const PackingPage = () => {
  const { canUse } = usePlatformPermissions();
  const canManage = canUse(PLATFORM_MANAGE_PERMISSION.LOGISTICS);
  const { openHubs, selectedHub, selectHub, isLoadingHubs, hasHubsError, retryHubs } =
    useSelectedHub();
  const ordersQuery = useInfiniteOrdersToPack(selectedHub?.id ?? null);
  const orders = ordersQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const isLoading = isLoadingHubs || (selectedHub !== null && ordersQuery.isPending);
  const [scannedBagCode, setScannedBagCode] = useState<string | null>(null);
  const bagLookup = useBagLookup(selectedHub?.id ?? null, scannedBagCode);
  const scannedOrderId = scannedBagCode === null ? null : bagLookup.data?.orderToPack?.orderId;
  const otherOrders = orders.filter((order) => order.orderId !== scannedOrderId);
  const isOnlyOrderScanned = orders.length > NO_ORDERS && otherOrders.length === NO_ORDERS;

  const switchHub = (hubId: string) => {
    setScannedBagCode(null);
    selectHub(hubId);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Inspect and pack</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Orders with bags at the hub. Inspect each bag, then pack the order into one parcel.
        </p>
      </div>

      {!isLoadingHubs && !selectedHub && (
        <NoOpenHubsNotice hasHubsError={hasHubsError} onRetry={retryHubs} />
      )}
      {selectedHub && (
        <>
          <HubPicker openHubs={openHubs} selectedHubId={selectedHub.id} onSelectHub={switchHub} />
          <BagScanner onBagCode={setScannedBagCode} />
          {scannedBagCode !== null && (
            <ScannedBagResult
              lookup={bagLookup}
              canManage={canManage}
              onClear={() => setScannedBagCode(null)}
            />
          )}
        </>
      )}

      {(isLoading || selectedHub) && !isOnlyOrderScanned && (
        <RecordList
          label="Orders to pack"
          noun={ORDER_TO_PACK_NOUN}
          records={otherOrders.map((order) => ({ ...order, id: order.orderId }))}
          isLoading={isLoading}
          errorMessage={ordersQuery.isError ? "We couldn't load the orders to pack." : null}
          onRetry={() => void ordersQuery.refetch()}
          emptyMessage="Nothing to pack. Bags show up here once they're checked in."
          hasMore={ordersQuery.hasNextPage}
          isLoadingMore={ordersQuery.isFetchingNextPage}
          onLoadMore={() => void ordersQuery.fetchNextPage()}
          renderRecord={(order) => <OrderToPackCard order={order} canManage={canManage} />}
        />
      )}
    </div>
  );
};
