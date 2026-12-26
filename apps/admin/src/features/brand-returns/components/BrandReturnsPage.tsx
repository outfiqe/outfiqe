import { Badge, Button, FormBanner, Skeleton } from "@outfiqe/design-system";
import { formatDateTime } from "@outfiqe/utils";

import { formatShortOrderId } from "@/features/brand-orders/utils/shipmentStatus.utils";
import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";
import { CrmPageHeader } from "@/features/crm/components/CrmPageHeader";
import { getErrorMessage } from "@/lib/errorMessages";

import { BRAND_RETURN_STATUS, type BrandReturn } from "../api/brandReturnsSchemas";
import { BRAND_RETURN_SOURCE_LABEL } from "../constants/brandReturns.constants";
import { useBrandReturns } from "../hooks/useBrandReturns";
import { useConfirmBrandReturn } from "../hooks/useConfirmBrandReturn";
import {
  describeReturnLine,
  describeReturnStatus,
  isAwaitingBrandConfirmation,
} from "../utils/brandReturns.utils";

const ROW_SKELETON_COUNT = 4;
const ROW_CLASS_NAME = "space-y-2 rounded-xl border border-border bg-card p-4";

type ReturnRowProps = {
  brandReturn: BrandReturn;
  isConfirming: boolean;
  onConfirm: (brandReturnId: string) => void;
};

const ReturnRow = ({ brandReturn, isConfirming, onConfirm }: ReturnRowProps) => {
  const { id, orderId, source, status, lines, droppedOffAt } = brandReturn;

  return (
    <li className={ROW_CLASS_NAME}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">
          Order {formatShortOrderId(orderId)} · {BRAND_RETURN_SOURCE_LABEL[source]}
        </h2>
        <Badge
          tone={status === BRAND_RETURN_STATUS.CONFIRMED ? "positive" : "neutral"}
          showDot={false}
        >
          {describeReturnStatus(brandReturn)}
        </Badge>
      </div>
      <ul className="break-words text-sm text-muted-foreground">
        {lines.map((line, lineIndex) => (
          <li key={lineIndex}>{describeReturnLine(line)}</li>
        ))}
      </ul>
      {droppedOffAt && (
        <p className="text-xs text-muted-foreground">
          Handed over <time dateTime={droppedOffAt}>{formatDateTime(droppedOffAt)}</time>
        </p>
      )}
      {isAwaitingBrandConfirmation(brandReturn) && (
        <Button size="sm" isLoading={isConfirming} onClick={() => onConfirm(id)}>
          Confirm received
        </Button>
      )}
    </li>
  );
};

const BrandReturnsPageContent = () => {
  const { data, isLoading, error, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useBrandReturns();
  const confirmReturn = useConfirmBrandReturn();
  const brandReturns = data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div>
      <CrmPageHeader
        title="Returns"
        description="Items our rider brings back. Confirm when you have them; items in good condition go back into your stock. If you don't confirm within 48 hours, we confirm for you."
      />

      <div className="mt-6 space-y-3">
        {error && <FormBanner>{getErrorMessage(error)}</FormBanner>}
        {confirmReturn.isError && (
          <FormBanner>{getBrandActionErrorMessage(confirmReturn.error)}</FormBanner>
        )}
        {isLoading && (
          <div role="status" aria-label="Loading returns" className="space-y-3">
            {Array.from({ length: ROW_SKELETON_COUNT }, (_unused, rowIndex) => (
              <Skeleton key={rowIndex} className="h-24 w-full rounded-xl" />
            ))}
          </div>
        )}
        {data && brandReturns.length === 0 && (
          <p className="text-sm text-muted-foreground">No returns right now.</p>
        )}

        {brandReturns.length > 0 && (
          <ul className="space-y-3">
            {brandReturns.map((brandReturn) => (
              <ReturnRow
                key={brandReturn.id}
                brandReturn={brandReturn}
                isConfirming={confirmReturn.isPending && confirmReturn.variables === brandReturn.id}
                onConfirm={confirmReturn.mutate}
              />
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
      </div>
    </div>
  );
};

export const BrandReturnsPage = () => (
  <BrandPermissionGate permission={BRAND_PERMISSION.RETURNS_HANDLE}>
    <BrandReturnsPageContent />
  </BrandPermissionGate>
);
