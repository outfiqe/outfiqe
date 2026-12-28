import { OverviewEmptyLine, OverviewListCard, OverviewListRow } from "@outfiqe/components";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import { formatRupees } from "@/features/crm/utils/format.utils";

import type { BrandOverview } from "../api/brandOverviewSchemas";

const SINGLE_UNIT = 1;
const EARNINGS_PATH = "/brand/earnings";

const toStockLabel = (stockLeft: number) =>
  `${stockLeft.toLocaleString()} ${stockLeft === SINGLE_UNIT ? "item" : "items"} left`;

type BrandOverviewDetailsProps = {
  overview: BrandOverview;
  canViewEarnings: boolean;
  canViewProducts: boolean;
};

export const BrandOverviewDetails = ({
  overview,
  canViewEarnings,
  canViewProducts,
}: BrandOverviewDetailsProps) => {
  const { topProducts, lowStockProducts, kpis } = overview;
  const { periodDays, pendingPayout, availablePayout } = kpis;
  const hasPayoutFigures = canViewEarnings && pendingPayout !== null && availablePayout !== null;
  const productHref = (productId: string) =>
    canViewProducts ? `/brand/products/${productId}` : undefined;

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <OverviewListCard
        title="Best sellers"
        description={`What sold most in the last ${periodDays} days.`}
      >
        {topProducts.length === 0 ? (
          <OverviewEmptyLine>No sales in this period.</OverviewEmptyLine>
        ) : (
          topProducts.map(({ id, name, imageUrl, unitsSold, revenue }) => (
            <OverviewListRow
              {...brandPlatformComponents}
              key={id}
              href={productHref(id)}
              imageUrl={imageUrl}
              title={name}
              detail={`${unitsSold.toLocaleString()} sold`}
              value={formatRupees(revenue)}
            />
          ))
        )}
      </OverviewListCard>

      <OverviewListCard title="Running low" description="Restock these before they sell out.">
        {lowStockProducts.length === 0 ? (
          <OverviewEmptyLine>Nothing is running low.</OverviewEmptyLine>
        ) : (
          lowStockProducts.map(({ id, name, imageUrl, stockLeft }) => (
            <OverviewListRow
              {...brandPlatformComponents}
              key={id}
              href={productHref(id)}
              imageUrl={imageUrl}
              title={name}
              detail="Update stock in Products"
              value={toStockLabel(stockLeft)}
            />
          ))
        )}
      </OverviewListCard>

      {hasPayoutFigures && (
        <OverviewListCard
          title="Your money"
          description="Money from a sale starts as pending, then becomes yours to withdraw once the order clears."
        >
          <OverviewListRow
            {...brandPlatformComponents}
            href={EARNINGS_PATH}
            title="Pending"
            detail="From recent sales. You can't withdraw this yet."
            value={formatRupees(pendingPayout)}
          />
          <OverviewListRow
            {...brandPlatformComponents}
            href={EARNINGS_PATH}
            title="Ready to withdraw"
            detail="Cleared and yours to take out."
            value={formatRupees(availablePayout)}
          />
        </OverviewListCard>
      )}
    </div>
  );
};
