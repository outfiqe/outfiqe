import { BrandOrderRow } from "@outfiqe/components";
import { Link } from "@tanstack/react-router";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import type { BrandShipmentSummary } from "@/features/brand-orders/api/brandOrdersSchemas";

export const RecentOrders = ({ orders }: { orders: BrandShipmentSummary[] }) => (
  <section aria-labelledby="recent-orders-heading">
    <div className="flex items-center justify-between gap-3">
      <h2 id="recent-orders-heading" className="font-display text-lg font-bold text-foreground">
        Recent orders
      </h2>
      <Link to="/brand/orders" className="text-sm font-medium text-primary-strong hover:underline">
        View all
      </Link>
    </div>

    {orders.length === 0 ? (
      <p className="mt-4 rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
        No sales yet. They&apos;ll show up here once your products start selling.
      </p>
    ) : (
      <ul className="mt-4 space-y-3">
        {orders.map((order) => (
          <li key={order.id}>
            <BrandOrderRow
              {...brandPlatformComponents}
              shipment={order}
              href={`/brand/orders/${order.id}`}
            />
          </li>
        ))}
      </ul>
    )}
  </section>
);
