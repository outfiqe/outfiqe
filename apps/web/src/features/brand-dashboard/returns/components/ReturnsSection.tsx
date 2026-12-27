"use client";

import { BRAND_PAGE_COPY, BrandReturnRow } from "@outfiqe/components";
import { Button, FormBanner, Skeleton } from "@outfiqe/design-system";

import { brandPlatformComponents } from "@/shared/components/brandPlatformComponents";

import { useBrandReturns } from "../hooks/useBrandReturns";
import { useConfirmBrandReturn } from "../hooks/useConfirmBrandReturn";

const NO_RETURNS = 0;
const SKELETON_ROW_COUNT = 3;

export const ReturnsSection = () => {
  const { data, isPending, isError, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useBrandReturns();
  const confirmReturn = useConfirmBrandReturn();
  const brandReturns = data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-foreground">Returns</h1>
      <p className="mt-1 text-sm text-muted-foreground">{BRAND_PAGE_COPY.RETURNS}</p>

      {isError && (
        <div className="mt-6">
          <FormBanner>We couldn&apos;t load your returns. Please try again.</FormBanner>
        </div>
      )}

      {isPending && !isError && (
        <div role="status" aria-label="Loading returns" className="mt-6 space-y-3">
          {Array.from({ length: SKELETON_ROW_COUNT }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
      )}

      {!isPending && !isError && brandReturns.length === NO_RETURNS && (
        <p className="mt-6 rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          No returns right now.
        </p>
      )}

      {brandReturns.length > NO_RETURNS && (
        <ul className="mt-6 space-y-3">
          {brandReturns.map((brandReturn) => {
            const { id, fulfilmentGroupId } = brandReturn;
            return (
              <li key={id}>
                <BrandReturnRow
                  {...brandPlatformComponents}
                  brandReturn={brandReturn}
                  href={fulfilmentGroupId ? `/manage-orders/${fulfilmentGroupId}` : undefined}
                  isConfirming={confirmReturn.isPending && confirmReturn.variables === id}
                  onConfirm={() => confirmReturn.mutate(id)}
                />
              </li>
            );
          })}
        </ul>
      )}

      {hasNextPage && (
        <div className="mt-6 flex justify-center">
          <Button
            variant="outline"
            onClick={() => void fetchNextPage()}
            isLoading={isFetchingNextPage}
          >
            Load more
          </Button>
        </div>
      )}
    </div>
  );
};
