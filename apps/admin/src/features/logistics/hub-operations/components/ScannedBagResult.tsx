import { Button, FormBanner, Skeleton } from "@outfiqe/design-system";

import { getErrorMessage } from "@/lib/errorMessages";

import type { useBagLookup } from "../hooks/useBagLookup";
import { BagDetailsPanel } from "./BagDetailsPanel";
import { OrderToPackCard } from "./OrderToPackCard";

type ScannedBagResultProps = {
  lookup: ReturnType<typeof useBagLookup>;
  canManage: boolean;
  onClear: () => void;
};

export const ScannedBagResult = ({ lookup, canManage, onClear }: ScannedBagResultProps) => {
  const { data: bag, error, isPending, isError, refetch } = lookup;

  return (
    <div className="space-y-3">
      {isPending && (
        <div aria-busy="true" aria-label="Looking up the bag">
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
      )}
      {isError && (
        <FormBanner>
          {getErrorMessage(error)}{" "}
          <button type="button" className="cursor-pointer underline" onClick={() => void refetch()}>
            Try again
          </button>
        </FormBanner>
      )}
      {bag?.orderToPack ? (
        <>
          <p className="text-sm font-medium text-foreground" role="status">
            The scanned bag is waiting to be packed.
          </p>
          <OrderToPackCard
            order={bag.orderToPack}
            canManage={canManage}
            scannedGroupId={bag.fulfilmentGroupId}
          />
        </>
      ) : (
        bag && <BagDetailsPanel bag={bag} />
      )}
      <Button variant="outline" onClick={onClear}>
        Scan another bag
      </Button>
    </div>
  );
};
