"use client";

import { PickupSlipSheet } from "@outfiqe/components";
import { Button, FormBanner, Skeleton } from "@outfiqe/design-system";

import { useBrandShipment } from "../../shipments/hooks/useBrandShipment";
import { formatShortOrderId } from "../../shipments/utils/shipmentStatus";

type PickupSlipPrintPageProps = {
  fulfilmentGroupId: string;
};

export const PickupSlipPrintPage = ({ fulfilmentGroupId }: PickupSlipPrintPageProps) => {
  const { data: shipment, isPending, isError } = useBrandShipment(fulfilmentGroupId);

  if (isError) {
    return (
      <main className="mx-auto max-w-md p-6">
        <FormBanner>We couldn&apos;t load this pickup slip. Please try again.</FormBanner>
      </main>
    );
  }

  if (isPending || !shipment) {
    return (
      <main className="mx-auto max-w-md space-y-4 p-6" aria-busy="true" aria-label="Loading">
        <Skeleton className="h-56 w-56 rounded-lg" />
        <Skeleton className="h-24 w-full rounded-lg" />
      </main>
    );
  }

  if (!shipment.pickupCode) {
    return (
      <main className="mx-auto max-w-md p-6">
        <FormBanner>
          This order isn&apos;t collected by Outfiqe, so it has no pickup slip.
        </FormBanner>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md p-6">
      <div className="mb-4 flex justify-end print:hidden">
        <Button onClick={() => window.print()}>Print</Button>
      </div>

      <PickupSlipSheet
        orderLabel={formatShortOrderId(shipment.orderId)}
        pickupCode={shipment.pickupCode}
        items={shipment.items}
      />
    </main>
  );
};
