import { RecordList, RecordRow, StatusBadge } from "@outfiqe/components";
import { Button } from "@outfiqe/design-system";
import { formatDate, formatRupees } from "@outfiqe/utils";
import { useState } from "react";

import { REDEMPTION_STATUS_DESCRIPTION } from "../constants/couponStatus.constants";
import { useInfiniteRedemptions } from "../hooks/useInfiniteRedemptions";

const REDEMPTION_NOUN = { singular: "redemption", plural: "redemptions" };

export const RedemptionLookupSection = () => {
  const [codeInput, setCodeInput] = useState("");
  const [orderIdInput, setOrderIdInput] = useState("");
  const [filters, setFilters] = useState<{ code?: string; orderId?: string } | null>(null);

  const {
    data: redemptionsQuery,
    isLoading,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteRedemptions(filters ?? {}, filters !== null);
  const redemptions = redemptionsQuery?.pages.flatMap((page) => page.redemptions) ?? [];

  const search = () => {
    const code = codeInput.trim();
    const orderId = orderIdInput.trim();
    if (!code && !orderId) return;
    setFilters({ code: code || undefined, orderId: orderId || undefined });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground" htmlFor="lookup-code">
            Coupon code
          </label>
          <input
            id="lookup-code"
            value={codeInput}
            onChange={(event) => setCodeInput(event.target.value)}
            placeholder="WELCOME300"
            className="h-11 w-48 rounded-lg border border-border bg-background px-3.5 text-sm text-foreground outline-none transition-colors focus-visible:border-foreground"
          />
        </div>
        <div>
          <label
            className="mb-1.5 block text-sm font-medium text-foreground"
            htmlFor="lookup-order-id"
          >
            Order ID
          </label>
          <input
            id="lookup-order-id"
            value={orderIdInput}
            onChange={(event) => setOrderIdInput(event.target.value)}
            className="h-11 w-64 rounded-lg border border-border bg-background px-3.5 text-sm text-foreground outline-none transition-colors focus-visible:border-foreground"
          />
        </div>
        <Button onClick={search}>Search</Button>
      </div>

      {filters !== null && (
        <RecordList
          label="Redemptions"
          noun={REDEMPTION_NOUN}
          records={redemptions}
          isLoading={isLoading}
          errorMessage={error ? "Couldn't search redemptions." : null}
          onRetry={() => void refetch()}
          emptyMessage="No matching redemptions."
          hasMore={hasNextPage}
          isLoadingMore={isFetchingNextPage}
          onLoadMore={() => void fetchNextPage()}
          renderRecord={({
            couponCode,
            status,
            flaggedForReview,
            flagReason,
            releasedReason,
            userEmail,
            orderId,
            discountAmount,
            createdAt,
          }) => (
            <RecordRow
              title={couponCode}
              details={
                <>
                  <span className="block">
                    {userEmail} · Order {orderId} · {formatRupees(discountAmount)} discount ·{" "}
                    {formatDate(createdAt)}
                  </span>
                  {flaggedForReview && flagReason && (
                    <span className="block text-destructive">Flag: {flagReason}</span>
                  )}
                  {status === "RELEASED" && releasedReason && (
                    <span className="block text-destructive">Refusal reason: {releasedReason}</span>
                  )}
                </>
              }
              trailing={
                <>
                  <StatusBadge {...REDEMPTION_STATUS_DESCRIPTION[status]} />
                  {flaggedForReview && <StatusBadge label="Flagged for review" tone="negative" />}
                </>
              }
            />
          )}
        />
      )}
    </div>
  );
};
