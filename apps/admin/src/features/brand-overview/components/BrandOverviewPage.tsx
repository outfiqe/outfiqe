import {
  CLICKABLE_STAT_CARD_CLASS_NAME,
  FilterChip,
  FormBanner,
  StatCard,
  StatCardSkeleton,
} from "@outfiqe/design-system";
import { ChartCard, TrendChart } from "@outfiqe/design-system/charts";
import { formatShortDate } from "@outfiqe/utils";

import { StatCardFooterLink } from "@/components/MetricParts";
import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { useBrandWorkspaceAccess } from "@/features/brand-workspace/hooks/useBrandWorkspaceAccess";
import { CrmPageHeader } from "@/features/crm/components/CrmPageHeader";
import { CrmUpgradePromoCard } from "@/features/crm/upgrade/components/CrmUpgradePromoCard";
import { formatRupees } from "@/features/crm/utils/format.utils";
import { getErrorMessage } from "@/lib/errorMessages";
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import type { BrandOverview } from "../api/brandOverviewSchemas";
import {
  DEFAULT_OVERVIEW_PERIOD_DAYS,
  OVERVIEW_PERIOD_OPTIONS,
  type OverviewPeriodDays,
  toOverviewRange,
} from "../constants/overviewPeriod.constants";
import { useBrandOverview } from "../hooks/useBrandOverview";
import { BrandOverviewDetails } from "./BrandOverviewDetails";

const PERIOD_FILTER = oneOfFilter(
  OVERVIEW_PERIOD_OPTIONS.map(toOverviewRange),
  toOverviewRange(DEFAULT_OVERVIEW_PERIOD_DAYS),
);
const KPI_CARD_COUNT = 5;
const KPI_GRID_CLASS = "grid gap-3 sm:grid-cols-2 lg:grid-cols-3";
const NO_REVENUE_YET = 0;

const KPI_HINT = {
  periodRevenue:
    "Total value of items sold from your products in this period, before platform and payment fees. Cancelled and failed orders are not counted.",
  lifetimeRevenue: "Total value of every item ever sold from your products, before fees.",
  productCount: "Live products in your catalogue. Deleted products are not counted.",
  lowStockCount: "Live products with only a few items left in stock across all their sizes.",
  unfulfilledItemCount: "Items that have not been delivered or cancelled yet.",
} as const;

const toRevenueDelta = ({ kpis }: BrandOverview) => {
  const difference = kpis.periodRevenue - kpis.previousPeriodRevenue;
  if (difference === NO_REVENUE_YET) return undefined;

  return {
    value: `${difference > NO_REVENUE_YET ? "+" : "−"}${formatRupees(Math.abs(difference))}`,
    tone: difference > NO_REVENUE_YET ? "positive" : "negative",
    label: `vs previous ${kpis.periodDays} days`,
  } as const;
};

const OverviewKpis = ({ overview }: { overview: BrandOverview }) => {
  const { kpis } = overview;

  return (
    <div className={KPI_GRID_CLASS}>
      <StatCard
        label={`Revenue (${kpis.periodDays} days)`}
        value={formatRupees(kpis.periodRevenue)}
        delta={toRevenueDelta(overview)}
        hint={KPI_HINT.periodRevenue}
        className={CLICKABLE_STAT_CARD_CLASS_NAME}
        footer={
          <StatCardFooterLink
            to="/brand/orders"
            period={`${kpis.periodOrderCount.toLocaleString()} orders`}
          />
        }
      />
      <StatCard
        label="Lifetime revenue"
        value={formatRupees(kpis.lifetimeRevenue)}
        hint={KPI_HINT.lifetimeRevenue}
      />
      <StatCard
        label="Products"
        value={kpis.productCount.toLocaleString()}
        hint={KPI_HINT.productCount}
        className={CLICKABLE_STAT_CARD_CLASS_NAME}
        footer={<StatCardFooterLink to="/brand/products" period="Manage products" />}
      />
      <StatCard
        label="Low stock"
        value={kpis.lowStockCount.toLocaleString()}
        hint={KPI_HINT.lowStockCount}
        className={CLICKABLE_STAT_CARD_CLASS_NAME}
        footer={<StatCardFooterLink to="/brand/products" period="Update stock" />}
      />
      <StatCard
        label="To fulfil"
        value={kpis.unfulfilledItemCount.toLocaleString()}
        hint={KPI_HINT.unfulfilledItemCount}
        className={CLICKABLE_STAT_CARD_CLASS_NAME}
        footer={<StatCardFooterLink to="/brand/orders" period="Open orders" />}
      />
    </div>
  );
};

const RevenueTrendTable = ({ overview }: { overview: BrandOverview }) => (
  <table>
    <caption>Revenue per day over the chosen period</caption>
    <thead>
      <tr>
        <th scope="col">Date</th>
        <th scope="col">Revenue</th>
        <th scope="col">Orders</th>
      </tr>
    </thead>
    <tbody>
      {overview.trend.map(({ date, revenue, orderCount }) => (
        <tr key={date}>
          <td>{date}</td>
          <td>{formatRupees(revenue)}</td>
          <td>{orderCount}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

const RevenueTrendCard = ({ overview }: { overview: BrandOverview }) => (
  <ChartCard
    title="Revenue"
    description={`Sales of your products per day, last ${overview.kpis.periodDays} days`}
    ariaLabel="Revenue from your products per day over the chosen period"
    isEmpty={overview.kpis.lifetimeRevenue === NO_REVENUE_YET}
    emptyMessage="Not enough data yet. Revenue will show here once your products start selling."
    dataTable={<RevenueTrendTable overview={overview} />}
  >
    <TrendChart
      data={overview.trend}
      xKey="date"
      variant="area"
      series={[{ dataKey: "revenue", label: "Revenue" }]}
      formatXTick={(value) => formatShortDate(String(value))}
      formatYTick={(value) => value.toLocaleString()}
      formatTooltipValue={(value) => formatRupees(Number(value))}
      formatTooltipLabel={(label) => formatShortDate(String(label))}
    />
  </ChartCard>
);

const OverviewSkeleton = () => (
  <div className={KPI_GRID_CLASS} role="status" aria-label="Loading overview">
    {Array.from({ length: KPI_CARD_COUNT }, (_unused, cardIndex) => (
      <StatCardSkeleton key={cardIndex} />
    ))}
  </div>
);

const BrandOverviewPageContent = () => {
  const [range, setRange] = useSearchFilter("range", PERIOD_FILTER);
  const periodDays =
    OVERVIEW_PERIOD_OPTIONS.find((days) => toOverviewRange(days) === range) ??
    DEFAULT_OVERVIEW_PERIOD_DAYS;
  const { data: overview, isLoading, error } = useBrandOverview(periodDays);
  const { can } = useBrandWorkspaceAccess();

  return (
    <div>
      <CrmPageHeader
        title="Brand overview"
        description="Your revenue, stock and recent orders at a glance."
      />

      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Time period">
        {OVERVIEW_PERIOD_OPTIONS.map((days: OverviewPeriodDays) => (
          <FilterChip
            key={days}
            isSelected={days === periodDays}
            onClick={() => setRange(toOverviewRange(days))}
          >
            Last {days} days
          </FilterChip>
        ))}
      </div>

      <div className="mt-4 space-y-6">
        <CrmUpgradePromoCard />
        {isLoading && <OverviewSkeleton />}
        {error && <FormBanner>{getErrorMessage(error)}</FormBanner>}
        {overview && (
          <>
            <OverviewKpis overview={overview} />
            <RevenueTrendCard overview={overview} />
            <BrandOverviewDetails
              overview={overview}
              canViewEarnings={can(BRAND_PERMISSION.EARNINGS_VIEW)}
              canViewOrders={can(BRAND_PERMISSION.ORDERS_VIEW)}
            />
          </>
        )}
      </div>
    </div>
  );
};

export const BrandOverviewPage = () => (
  <BrandPermissionGate permission={BRAND_PERMISSION.OVERVIEW_VIEW}>
    <BrandOverviewPageContent />
  </BrandPermissionGate>
);
