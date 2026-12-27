"use client";

import { BrandSaleRow } from "@outfiqe/components";
import { Button, FormBanner, Skeleton } from "@outfiqe/design-system";

import { brandPlatformComponents } from "@/shared/components/brandPlatformComponents";

import { useBrandSales } from "../hooks/useBrandSales";

const NO_SALES = 0;
const SKELETON_ROW_COUNT = 3;

export const BrandSalesHistory = () => {
  const { data, isPending, isError, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useBrandSales();
  const sales = data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <section aria-labelledby="brand-sales-heading">
      <h2 id="brand-sales-heading" className="font-display text-lg font-bold text-foreground">
        Sales history
      </h2>

      {isError && (
        <div className="mt-4">
          <FormBanner>We couldn&apos;t load your sales right now. Please try again.</FormBanner>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      )}

      {isPending && !isError && (
        <div role="status" aria-label="Loading sales" className="mt-4 space-y-3">
          {Array.from({ length: SKELETON_ROW_COUNT }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
      )}

      {!isPending && !isError && sales.length === NO_SALES && (
        <p className="mt-4 rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          No earnings yet. Sales show up here.
        </p>
      )}

      {sales.length > NO_SALES && (
        <ul className="mt-4 space-y-3">
          {sales.map((sale) => (
            <li key={sale.id}>
              <BrandSaleRow
                {...brandPlatformComponents}
                sale={sale}
                href={
                  sale.fulfilmentGroupId ? `/manage-orders/${sale.fulfilmentGroupId}` : undefined
                }
              />
            </li>
          ))}
        </ul>
      )}

      {hasNextPage && (
        <div className="mt-4 flex justify-center">
          <Button
            variant="outline"
            onClick={() => void fetchNextPage()}
            isLoading={isFetchingNextPage}
          >
            Load more
          </Button>
        </div>
      )}
    </section>
  );
};
