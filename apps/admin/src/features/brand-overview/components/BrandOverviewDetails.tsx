import { MetricEmptyState, MetricRow, MetricSection } from "@/components/MetricParts";
import { formatRupees } from "@/features/crm/utils/format.utils";

import type { BrandOverview } from "../api/brandOverviewSchemas";
import { RecentOrders } from "./RecentOrders";

const SINGLE_UNIT = 1;

const toStockLabel = (stockLeft: number) =>
  `${stockLeft.toLocaleString()} ${stockLeft === SINGLE_UNIT ? "item" : "items"} left`;

type BrandOverviewDetailsProps = {
  overview: BrandOverview;
  canViewEarnings: boolean;
  canViewOrders: boolean;
};

export const BrandOverviewDetails = ({
  overview,
  canViewEarnings,
  canViewOrders,
}: BrandOverviewDetailsProps) => {
  const { topProducts, lowStockProducts, kpis, recentOrders } = overview;
  const { pendingPayout, availablePayout } = kpis;
  const hasPayoutFigures = canViewEarnings && pendingPayout !== null && availablePayout !== null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <MetricSection
          title="Best sellers"
          description={`What sold most in the last ${kpis.periodDays} days.`}
        >
          {topProducts.length === 0 ? (
            <MetricEmptyState>No sales in this period.</MetricEmptyState>
          ) : (
            topProducts.map(({ id, name, unitsSold, revenue }) => (
              <MetricRow
                key={id}
                label={name}
                detail={`${unitsSold.toLocaleString()} sold`}
                value={formatRupees(revenue)}
              />
            ))
          )}
        </MetricSection>

        <MetricSection title="Running low" description="Restock these before they sell out.">
          {lowStockProducts.length === 0 ? (
            <MetricEmptyState>Nothing is running low.</MetricEmptyState>
          ) : (
            lowStockProducts.map(({ id, name, stockLeft }) => (
              <MetricRow key={id} label={name} value={toStockLabel(stockLeft)} />
            ))
          )}
        </MetricSection>
      </div>

      {hasPayoutFigures && (
        <MetricSection
          title="Your money"
          description="Money from a sale starts as pending, then becomes yours to withdraw once the order clears."
        >
          <MetricRow
            label="Pending"
            detail="From recent sales."
            value={formatRupees(pendingPayout)}
          />
          <MetricRow
            label="Ready to withdraw"
            detail="Cleared and yours to take out."
            value={formatRupees(availablePayout)}
          />
        </MetricSection>
      )}

      {canViewOrders && <RecentOrders orders={recentOrders} />}
    </div>
  );
};
