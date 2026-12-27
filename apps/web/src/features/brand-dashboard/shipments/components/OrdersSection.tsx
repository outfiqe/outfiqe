"use client";

import { BrandOrderRow } from "@outfiqe/components";
import { Button, FormBanner, SearchInput, Skeleton } from "@outfiqe/design-system";
import { useDebouncedSearch } from "@outfiqe/hooks";

import { brandPlatformComponents } from "@/shared/components/brandPlatformComponents";

import { MissingPickupLocationBanner } from "../../pickups/components/MissingPickupLocationBanner";
import { DeliveryReliabilityPanel } from "../../reliability/components/DeliveryReliabilityPanel";
import { useBrandShipments } from "../hooks/useBrandShipments";

const SKELETON_ROW_COUNT = 4;

export const OrdersSection = () => {
  const { searchText, setSearchText, search } = useDebouncedSearch();
  const { data, isPending, isError, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useBrandShipments(search);
  const shipments = data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div>
      <MissingPickupLocationBanner />
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Orders</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          One shipment per order. Pack your items and our rider collects them.
        </p>
      </div>
      <DeliveryReliabilityPanel />

      <SearchInput
        value={searchText}
        onValueChange={setSearchText}
        placeholder="Search by product or order number"
        className="mt-6 max-w-md"
      />

      {isError && (
        <div className="mt-6">
          <FormBanner>We couldn&apos;t load your orders right now. Please try again.</FormBanner>
        </div>
      )}

      {isPending && !isError && (
        <div className="mt-6 space-y-3">
          {Array.from({ length: SKELETON_ROW_COUNT }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
      )}

      {!isPending && !isError && shipments.length === 0 && search && (
        <p className="mt-6 text-sm text-muted-foreground">No orders match this search.</p>
      )}

      {!isPending && !isError && shipments.length === 0 && !search && (
        <div className="mt-6 flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border p-10 text-center">
          <p className="text-sm text-muted-foreground">
            No sales yet — orders will show up here once your products start selling.
          </p>
        </div>
      )}

      {shipments.length > 0 && (
        <div className="mt-6 space-y-3">
          {shipments.map((shipment) => (
            <BrandOrderRow
              key={shipment.id}
              {...brandPlatformComponents}
              shipment={shipment}
              href={`/manage-orders/${shipment.id}`}
            />
          ))}
        </div>
      )}

      {hasNextPage && (
        <div className="mt-6 flex justify-center">
          <Button
            variant="outline"
            onClick={() => void fetchNextPage()}
            isLoading={isFetchingNextPage}
          >
            Load more
          </Button>
        </div>
      )}
    </div>
  );
};
