import { RecordList, RecordRow, StatusBadge } from "@outfiqe/components";

import { RELIABILITY_LEVEL_DESCRIPTION } from "../constants/reliabilityLabels";
import { useBrandsToWatch } from "../hooks/useBrandsToWatch";

const BRAND_NOUN = { singular: "brand", plural: "brands" };

export const BrandReliabilityPage = () => {
  const { data: brands, isPending, isError, refetch } = useBrandsToWatch();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Brand reliability</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Brands with 3 or more problems in the last 30 days: missing items, failed quality checks
          and wasted rider visits. A brand is warned at 5 problems that are more than 10% of its
          pickups, and needs review at 10 that are more than 20%. Brands new to Outfiqe pickup
          (first 30 days or first 20 pickups) are never warned. Reaching out early, and any
          suspension, stays your decision.
        </p>
      </div>

      <RecordList
        label="Brands to watch"
        noun={BRAND_NOUN}
        records={brands?.map((brand) => ({ ...brand, id: brand.brandId })) ?? []}
        isLoading={isPending}
        errorMessage={isError ? "We couldn't load brand reliability." : null}
        onRetry={() => void refetch()}
        emptyMessage="No brand has had 3 or more problems in the last 30 days."
        renderRecord={({
          brandName,
          incidentCount,
          pickupCount,
          incidentRatePercent,
          isNewToPickup,
          level,
        }) => (
          <RecordRow
            title={brandName}
            details={`${incidentCount} problems in 30 days · ${pickupCount} pickups (${incidentRatePercent}%)`}
            trailing={
              <>
                {isNewToPickup && <StatusBadge label="New to pickup" tone="neutral" />}
                <StatusBadge {...RELIABILITY_LEVEL_DESCRIPTION[level]} />
              </>
            }
          />
        )}
      />
    </div>
  );
};
