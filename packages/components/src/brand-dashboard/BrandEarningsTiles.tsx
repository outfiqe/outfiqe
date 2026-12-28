import { StatCard, StatCardSkeleton } from "@outfiqe/design-system";

import { EARNINGS_TILES } from "./brandDashboard.constants";
import type { BrandEarningsTotals } from "./brandDashboard.types";
import { formatRupees } from "./brandDashboard.utils";

const TILE_GRID_CLASS_NAME = "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5";

export const BrandEarningsTiles = ({ totals }: { totals: BrandEarningsTotals | undefined }) =>
  totals ? (
    <div role="group" aria-label="Earnings summary" className={TILE_GRID_CLASS_NAME}>
      {EARNINGS_TILES.map(({ key, label }) => (
        <StatCard key={key} label={label} value={formatRupees(totals[key])} />
      ))}
    </div>
  ) : (
    <div role="status" aria-label="Loading earnings" className={TILE_GRID_CLASS_NAME}>
      {EARNINGS_TILES.map(({ key }) => (
        <StatCardSkeleton key={key} />
      ))}
    </div>
  );
