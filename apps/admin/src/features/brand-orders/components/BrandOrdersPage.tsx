import { Badge, Button, FormBanner, SearchInput, Skeleton } from "@outfiqe/design-system";
import { useDebouncedValue } from "@outfiqe/hooks";
import { formatDate } from "@outfiqe/utils";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { CrmPageHeader } from "@/features/crm/components/CrmPageHeader";
import { getErrorMessage } from "@/lib/errorMessages";

import type { BrandShipmentSummary } from "../api/brandOrdersSchemas";
import { useBrandShipments } from "../hooks/useBrandShipments";
import { describeShipmentStatus, formatShortOrderId } from "../utils/shipmentStatus.utils";

const SEARCH_DEBOUNCE_MS = 300;
const ROW_SKELETON_COUNT = 5;
const ROW_CLASS_NAME =
  "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4";
const SINGLE_ITEM = 1;

const ShipmentRow = ({ shipment }: { shipment: BrandShipmentSummary }) => {
  const {
    id,
    orderId,
    orderCreatedAt,
    itemCount,
    totalQty,
    firstItemProductName,
    shipToCity,
    cancellationRequestedAt,
  } = shipment;
  const { label, tone } = describeShipmentStatus(shipment);
  const otherItemCount = itemCount - SINGLE_ITEM;

  return (
    <Link
      to="/brand/orders/$groupId"
      params={{ groupId: id }}
      className={`${ROW_CLASS_NAME} transition-colors hover:border-foreground`}
    >
      <div className="min-w-0">
        <h2 className="truncate font-display text-base font-bold text-foreground">
          {firstItemProductName}
          {otherItemCount > 0 ? ` + ${otherItemCount} more` : ""}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Order {formatShortOrderId(orderId)} · {formatDate(orderCreatedAt)} · {totalQty}{" "}
          {totalQty === SINGLE_ITEM ? "item" : "items"} · Ship to {shipToCity}
        </p>
      </div>
      <div className="flex shrink-0 gap-1.5 max-sm:shrink max-sm:flex-wrap">
        {cancellationRequestedAt && (
          <Badge tone="negative" showDot={false}>
            Cancellation requested
          </Badge>
        )}
        <Badge tone={tone} showDot={false}>
          {label}
        </Badge>
      </div>
    </Link>
  );
};

const ShipmentRowSkeleton = () => (
  <div className={ROW_CLASS_NAME} aria-hidden>
    <div>
      <Skeleton className="h-6 w-56" />
      <Skeleton className="mt-1 h-5 w-80 max-w-full" />
    </div>
    <Skeleton className="h-6 w-24 rounded-full" />
  </div>
);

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
        {isLoading &&
          Array.from({ length: ROW_SKELETON_COUNT }, (_unused, rowIndex) => (
            <ShipmentRowSkeleton key={rowIndex} />
          ))}
        {error && <FormBanner>{getErrorMessage(error)}</FormBanner>}
        {data && shipments.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {search
              ? `No orders match "${search}".`
              : "No orders yet. They show up here once your products sell."}
          </p>
        )}

        {shipments.map((shipment) => (
          <ShipmentRow key={shipment.id} shipment={shipment} />
        ))}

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
