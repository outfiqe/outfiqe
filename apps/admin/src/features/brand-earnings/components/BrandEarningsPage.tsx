import { Badge, Button, FormBanner, Skeleton } from "@outfiqe/design-system";
import { formatDate } from "@outfiqe/utils";

import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { CrmPageHeader } from "@/features/crm/components/CrmPageHeader";
import { formatRupees } from "@/features/crm/utils/format.utils";
import { getErrorMessage } from "@/lib/errorMessages";

import type { BrandPayout } from "../api/brandEarningsSchemas";
import {
  EARNINGS_SUMMARY_TILES,
  PAYOUT_STATUS_LABEL,
  PAYOUT_STATUS_TONE,
} from "../constants/brandEarnings.constants";
import { useBrandEarningsSummary, useBrandPayouts } from "../hooks/useBrandEarnings";
import { describePayoutBreakdown } from "../utils/brandEarnings.utils";

const ROW_SKELETON_COUNT = 4;

const PayoutRow = ({ payout }: { payout: BrandPayout }) => {
  const { productName, status, createdAt, platformFundedDiscountApplied } = payout;

  return (
    <li className="space-y-1 break-words rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">{productName}</h3>
        <Badge tone={PAYOUT_STATUS_TONE[status]} showDot={false}>
          {PAYOUT_STATUS_LABEL[status]}
        </Badge>
      </div>
      <p className="text-sm text-muted-foreground">{describePayoutBreakdown(payout)}</p>
      {platformFundedDiscountApplied && (
        <p className="text-xs text-muted-foreground">
          Outfiqe paid for a discount on this sale, so your earnings are unchanged.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        <time dateTime={createdAt}>{formatDate(createdAt)}</time>
      </p>
    </li>
  );
};

const EarningsSummary = () => {
  const { data, error } = useBrandEarningsSummary();

  if (error) return <FormBanner>{getErrorMessage(error)}</FormBanner>;

  return (
    <dl
      aria-label="Earnings summary"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
    >
      {EARNINGS_SUMMARY_TILES.map(({ key, label }) => (
        <div key={key} className="min-w-0 break-words rounded-xl border border-border bg-card p-4">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-1 font-display text-xl font-bold text-foreground">
            {data ? formatRupees(data[key]) : <Skeleton className="h-6 w-20" />}
          </dd>
        </div>
      ))}
    </dl>
  );
};

const PayoutHistory = () => {
  const { data, isLoading, error, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useBrandPayouts();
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
            <Skeleton key={rowIndex} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      )}
      {data && payouts.length === 0 && (
        <p className="text-sm text-muted-foreground">No earnings yet. Sales show up here.</p>
      )}
      {payouts.length > 0 && (
        <ul className="space-y-3">
          {payouts.map((payout) => (
            <PayoutRow key={payout.id} payout={payout} />
          ))}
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
