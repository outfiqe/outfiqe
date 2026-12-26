import { BrandEarningsTiles, BrandSaleRow } from "@outfiqe/components";
import { Button, FormBanner, Skeleton } from "@outfiqe/design-system";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { useBrandWorkspaceAccess } from "@/features/brand-workspace/hooks/useBrandWorkspaceAccess";
import { CrmPageHeader } from "@/features/crm/components/CrmPageHeader";
import { getErrorMessage } from "@/lib/errorMessages";

import { useBrandEarningsSummary, useBrandPayouts } from "../hooks/useBrandEarnings";

const ROW_SKELETON_COUNT = 4;

const EarningsSummary = () => {
  const { data, error } = useBrandEarningsSummary();

  if (error) return <FormBanner>{getErrorMessage(error)}</FormBanner>;

  return <BrandEarningsTiles totals={data} />;
};

const PayoutHistory = () => {
  const { data, isLoading, error, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useBrandPayouts();
  const { can } = useBrandWorkspaceAccess();
  const canViewOrders = can(BRAND_PERMISSION.ORDERS_VIEW);
  const payouts = data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <section aria-labelledby="payout-history-heading" className="mt-8 space-y-3">
      <h2 id="payout-history-heading" className="font-display text-lg font-bold text-foreground">
        Sales history
      </h2>
      {error && <FormBanner>{getErrorMessage(error)}</FormBanner>}
      {isLoading && (
        <div role="status" aria-label="Loading sales history" className="space-y-3">
          {Array.from({ length: ROW_SKELETON_COUNT }, (_unused, rowIndex) => (
            <Skeleton key={rowIndex} className="h-28 w-full rounded-2xl" />
          ))}
        </div>
      )}
      {data && payouts.length === 0 && (
        <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          No earnings yet. Sales show up here.
        </p>
      )}
      {payouts.length > 0 && (
        <ul className="space-y-3">
          {payouts.map((payout) => {
            const { id, fulfilmentGroupId } = payout;
            return (
              <li key={id}>
                <BrandSaleRow
                  {...brandPlatformComponents}
                  sale={payout}
                  href={
                    canViewOrders && fulfilmentGroupId
                      ? `/brand/orders/${fulfilmentGroupId}`
                      : undefined
                  }
                />
              </li>
            );
          })}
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
    </section>
  );
};

export const BrandEarningsPage = () => (
  <BrandPermissionGate permission={BRAND_PERMISSION.EARNINGS_VIEW}>
    <CrmPageHeader
      title="Earnings"
      description="What your sales have earned and where each payout stands. Bank details and withdrawals are handled by the brand owner."
    />
    <div className="mt-6">
      <EarningsSummary />
    </div>
    <PayoutHistory />
  </BrandPermissionGate>
);
