import { PickupSlipSheet } from "@outfiqe/components";
import { Button, FormBanner, Skeleton } from "@outfiqe/design-system";
import { formatOrderReference } from "@outfiqe/utils";

import { BackLink } from "@/components/BackLink";
import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { getErrorMessage } from "@/lib/errorMessages";

import { FULFILMENT_MODE } from "../api/brandOrdersSchemas";
import { useBrandShipment } from "../hooks/useBrandShipment";
import { unitsStillToSend } from "../utils/shipmentStatus.utils";

const NO_UNITS_LEFT = 0;

const PickupSlipContent = ({ groupId }: { groupId: string }) => {
  const { data: shipment, isLoading, error } = useBrandShipment(groupId);

  const renderSlip = () => {
    if (isLoading) {
      return (
        <div role="status" aria-label="Loading pickup slip" className="space-y-4">
          <Skeleton className="h-56 w-56 rounded-lg" />
          <Skeleton className="h-24 w-full rounded-lg" />
        </div>
      );
    }
    if (error) return <FormBanner>{getErrorMessage(error)}</FormBanner>;
    if (!shipment) return null;
    if (shipment.fulfilmentMode !== FULFILMENT_MODE.OUTFIQE_LOGISTICS) {
      return (
        <FormBanner>
          This order isn&apos;t collected by Outfiqe, so it has no pickup slip.
        </FormBanner>
      );
    }
    if (!shipment.pickupCode) {
      return <FormBanner>Mark this order ready for pickup to get its slip.</FormBanner>;
    }

    const bagItems = shipment.items
      .map(({ id, productName, sizeLabel, qty, refundedQty }) => ({
        id,
        productName,
        sizeLabel,
        qty: unitsStillToSend({ qty, refundedQty }),
      }))
      .filter(({ qty }) => qty > NO_UNITS_LEFT);

    return (
      <>
        <div className="flex justify-end print:hidden">
          <Button onClick={() => window.print()}>Print</Button>
        </div>
        <PickupSlipSheet
          orderLabel={formatOrderReference(shipment.orderId)}
          pickupCode={shipment.pickupCode}
          items={bagItems}
          className="bg-white"
        />
      </>
    );
  };

  return (
    <div className="max-w-md space-y-4">
      <div className="print:hidden">
        <BackLink to="/brand/orders/$groupId" params={{ groupId }}>
          Back to order
        </BackLink>
      </div>
      {renderSlip()}
    </div>
  );
};

export const PickupSlipPrintPage = ({ groupId }: { groupId: string }) => (
  <BrandPermissionGate permission={BRAND_PERMISSION.ORDERS_VIEW}>
    <PickupSlipContent groupId={groupId} />
  </BrandPermissionGate>
);
