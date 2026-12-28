import {
  BrandListRow,
  formatRupees,
  PAYMENT_STATUS_DESCRIPTION,
  RecordFilterChips,
  RecordList,
  RecordToolbar,
  SHIPMENT_STATUS_DESCRIPTION,
  StatusBadge,
} from "@outfiqe/components";
import { formatDate, formatOrderReference } from "@outfiqe/utils";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import { useRecordSearch } from "@/lib/useRecordSearch";
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import type { AdminOrderSummary, FulfilmentStatusValue } from "../api/ordersSchemas";
import { useInfiniteOrders } from "../hooks/useInfiniteOrders";

const ALL_STATUSES = "ALL";
type OrdersStatusTab = FulfilmentStatusValue | typeof ALL_STATUSES;

const TABS: OrdersStatusTab[] = [
  ALL_STATUSES,
  "PLACED",
  "PACKED",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "RETURNED",
];

const ORDERS_STATUS_FILTER = oneOfFilter<OrdersStatusTab>(TABS, ALL_STATUSES);

const STATUS_FILTER_OPTIONS = TABS.map((status) => ({
  value: status,
  label: status === ALL_STATUSES ? "All" : SHIPMENT_STATUS_DESCRIPTION[status].label,
}));
const ORDER_NOUN = { singular: "order", plural: "orders" };
const FIRST_ITEM = 1;

const describeOrderedItems = ({
  firstItemProductName,
  itemCount,
}: Pick<AdminOrderSummary, "firstItemProductName" | "itemCount">): string =>
  itemCount > FIRST_ITEM
    ? `${firstItemProductName} + ${itemCount - FIRST_ITEM} more`
    : firstItemProductName;

export const OrdersPage = () => {
  const [tab, setTab] = useSearchFilter("status", ORDERS_STATUS_FILTER);
  const { searchText, setSearchText, searchTerm } = useRecordSearch();

  const {
    data: ordersQuery,
    isLoading,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteOrders(tab === ALL_STATUSES ? undefined : tab, searchTerm || undefined);
  const orders = ordersQuery?.pages.flatMap((page) => page.orders) ?? [];

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-foreground">Orders</h1>

      <RecordToolbar
        search={{
          value: searchText,
          onValueChange: setSearchText,
          label: "Search orders",
          placeholder: "Order number, order ID, buyer email or phone",
        }}
      >
        <RecordFilterChips
          label="Filter by status"
          options={STATUS_FILTER_OPTIONS}
          value={tab}
          onChange={setTab}
        />
      </RecordToolbar>

      <RecordList
        label="Orders"
        noun={ORDER_NOUN}
        records={orders}
        isLoading={isLoading}
        errorMessage={error ? "Couldn't load orders." : null}
        onRetry={() => void refetch()}
        emptyMessage={searchTerm ? `No orders match "${searchTerm}".` : "Nothing here right now."}
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
        hasMedia
        renderRecord={(order) => (
          <BrandListRow
            {...brandPlatformComponents}
            href={`/orders/${order.id}`}
            imageUrl={order.firstItemImageUrl}
            title={describeOrderedItems(order)}
            details={
              <>
                <span className="block">
                  <span className="font-medium text-foreground">{order.buyerName}</span> ·{" "}
                  {formatRupees(order.total)}
                </span>
                <span className="block">
                  Order {formatOrderReference(order.id)} · {formatDate(order.createdAt)}
                </span>
              </>
            }
            trailing={
              <>
                <StatusBadge {...SHIPMENT_STATUS_DESCRIPTION[order.fulfilmentStatus]} />
                <StatusBadge {...PAYMENT_STATUS_DESCRIPTION[order.paymentStatus]} />
                {order.needsManualRefund && (
                  <StatusBadge label="Needs manual refund" tone="negative" />
                )}
              </>
            }
          />
        )}
      />
    </div>
  );
};
