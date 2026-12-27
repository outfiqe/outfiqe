import { BrandOrderRow } from "@outfiqe/components";
import { Button, FormBanner, SearchInput, Skeleton } from "@outfiqe/design-system";
import { useDebouncedValue } from "@outfiqe/hooks";
import { useState } from "react";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { CrmPageHeader } from "@/features/crm/components/CrmPageHeader";
import { getErrorMessage } from "@/lib/errorMessages";

import { useBrandShipments } from "../hooks/useBrandShipments";

const SEARCH_DEBOUNCE_MS = 300;
const ROW_SKELETON_COUNT = 5;

const BrandOrdersPageContent = () => {
  const [searchText, setSearchText] = useState("");
  const search = useDebouncedValue(searchText, SEARCH_DEBOUNCE_MS).trim();
  const { data, isLoading, error, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useBrandShipments(search);
  const shipments = data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div>
      <CrmPageHeader
        title="Orders"
        description="The parcels your brand needs to pack, hand over and track."
      />

      <SearchInput
        value={searchText}
        onValueChange={setSearchText}
        placeholder="Search by order number or product"
        ariaLabel="Search orders"
        className="mt-5 max-w-sm"
      />

      <div className="mt-6 space-y-3">
        {isLoading && (
          <div role="status" aria-label="Loading orders" className="space-y-3">
            {Array.from({ length: ROW_SKELETON_COUNT }, (_unused, rowIndex) => (
              <Skeleton key={rowIndex} className="h-28 w-full rounded-2xl" />
            ))}
          </div>
        )}
        {error && <FormBanner>{getErrorMessage(error)}</FormBanner>}
        {data && shipments.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            {search
              ? `No orders match "${search}".`
              : "No orders yet. They show up here once your products sell."}
          </p>
        )}

        {shipments.length > 0 && (
          <ul aria-label="Orders" className="space-y-3">
            {shipments.map((shipment) => (
              <li key={shipment.id}>
                <BrandOrderRow
                  {...brandPlatformComponents}
                  shipment={shipment}
                  href={`/brand/orders/${shipment.id}`}
                />
              </li>
            ))}
          </ul>
        )}

        {hasNextPage && (
          <Button
            variant="outline"
            onClick={() => void fetchNextPage()}
            isLoading={isFetchingNextPage}
            className="mx-auto"
          >
            Load more
          </Button>
        )}
      </div>
    </div>
  );
};

export const BrandOrdersPage = () => (
  <BrandPermissionGate permission={BRAND_PERMISSION.ORDERS_VIEW}>
    <BrandOrdersPageContent />
  </BrandPermissionGate>
);
