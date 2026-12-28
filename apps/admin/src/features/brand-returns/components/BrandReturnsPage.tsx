import { BRAND_PAGE_COPY, BrandReturnRow } from "@outfiqe/components";
import { Button, FormBanner, Skeleton } from "@outfiqe/design-system";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { useBrandWorkspaceAccess } from "@/features/brand-workspace/hooks/useBrandWorkspaceAccess";
import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";
import { CrmPageHeader } from "@/features/crm/components/CrmPageHeader";
import { getErrorMessage } from "@/lib/errorMessages";

import { useBrandReturns } from "../hooks/useBrandReturns";
import { useConfirmBrandReturn } from "../hooks/useConfirmBrandReturn";

const ROW_SKELETON_COUNT = 4;

const BrandReturnsPageContent = () => {
  const { data, isLoading, error, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useBrandReturns();
  const confirmReturn = useConfirmBrandReturn();
  const { can } = useBrandWorkspaceAccess();
  const canViewOrders = can(BRAND_PERMISSION.ORDERS_VIEW);
  const brandReturns = data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div>
      <CrmPageHeader title="Returns" description={BRAND_PAGE_COPY.RETURNS} />

      <div className="mt-6 space-y-3">
        {error && <FormBanner>{getErrorMessage(error)}</FormBanner>}
        {confirmReturn.isError && (
          <FormBanner>{getBrandActionErrorMessage(confirmReturn.error)}</FormBanner>
        )}
        {isLoading && (
          <div role="status" aria-label="Loading returns" className="space-y-3">
            {Array.from({ length: ROW_SKELETON_COUNT }, (_unused, rowIndex) => (
              <Skeleton key={rowIndex} className="h-28 w-full rounded-2xl" />
            ))}
          </div>
        )}
        {data && brandReturns.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            No returns right now.
          </p>
        )}

        {brandReturns.length > 0 && (
          <ul aria-label="Returns" className="space-y-3">
            {brandReturns.map((brandReturn) => {
              const { id, fulfilmentGroupId } = brandReturn;
              return (
                <li key={id}>
                  <BrandReturnRow
                    {...brandPlatformComponents}
                    brandReturn={brandReturn}
                    href={
                      canViewOrders && fulfilmentGroupId
                        ? `/brand/orders/${fulfilmentGroupId}`
                        : undefined
                    }
                    isConfirming={confirmReturn.isPending && confirmReturn.variables === id}
                    onConfirm={() => confirmReturn.mutate(id)}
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
      </div>
    </div>
  );
};

export const BrandReturnsPage = () => (
  <BrandPermissionGate permission={BRAND_PERMISSION.RETURNS_HANDLE}>
    <BrandReturnsPageContent />
  </BrandPermissionGate>
);
