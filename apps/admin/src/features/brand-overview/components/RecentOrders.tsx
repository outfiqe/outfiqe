import { formatDate } from "@outfiqe/utils";

import { MetricEmptyState, MetricLinkRow, MetricSection } from "@/components/MetricParts";
import type { BrandShipmentSummary } from "@/features/brand-orders/api/brandOrdersSchemas";
import {
  describeShipmentStatus,
  formatShortOrderId,
} from "@/features/brand-orders/utils/shipmentStatus.utils";

export const RecentOrders = ({ orders }: { orders: BrandShipmentSummary[] }) => (
  <MetricSection title="Recent orders">
    {orders.length === 0 ? (
      <MetricEmptyState>
        No sales yet. They&apos;ll show up here once your products start selling.
      </MetricEmptyState>
    ) : (
      orders.map((order) => (
        <MetricLinkRow
          key={order.id}
          to={`/brand/orders/${order.id}`}
          label={order.firstItemProductName}
          detail={`Order ${formatShortOrderId(order.orderId)} · ${formatDate(order.orderCreatedAt)}`}
          value={describeShipmentStatus(order).label}
        />
      ))
    )}
  </MetricSection>
);
