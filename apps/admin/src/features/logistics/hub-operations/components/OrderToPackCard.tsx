import { RecordRow, StatusBadge } from "@outfiqe/components";
import { Badge, Button, cn } from "@outfiqe/design-system";
import { formatDate } from "@outfiqe/utils";
import { useState } from "react";

import type { OrderToPack, PickupAtHub } from "../api/hubOperationsSchemas";
import { PICKUP_STATUS_LABELS } from "../constants/hubOperationLabels";
import { InspectionModal } from "./InspectionModal";
import { PackParcelModal } from "./PackParcelModal";

const NO_PICKUPS = 0;
const SHORT_ORDER_ID_START = 0;
const SHORT_ORDER_ID_LENGTH = 8;

type OrderToPackCardProps = {
  order: OrderToPack;
  canManage: boolean;
  scannedGroupId?: string;
};

export const OrderToPackCard = ({ order, canManage, scannedGroupId }: OrderToPackCardProps) => {
  const [pickupBeingInspected, setPickupBeingInspected] = useState<PickupAtHub | null>(null);
  const [isPackModalOpen, setIsPackModalOpen] = useState(false);
  const {
    orderId,
    customerName,
    city,
    paymentMethod,
    placedAt,
    pickupsAtHub,
    otherPickups,
    pickupsStillComing,
    shelfSpotNumber,
  } = order;
  const isEveryBagInspected = pickupsAtHub.every(({ isInspected }) => isInspected);

  return (
    <article>
      <RecordRow
        title={`${customerName} · ${city}`}
        details={`Order ${orderId.slice(SHORT_ORDER_ID_START, SHORT_ORDER_ID_LENGTH).toUpperCase()} · ${paymentMethod} · placed ${formatDate(placedAt)}`}
        trailing={
          <>
            {shelfSpotNumber !== null && (
              <Badge tone="positive" showDot={false} className="text-base font-bold">
                Shelf {shelfSpotNumber}
              </Badge>
            )}
            {pickupsStillComing === NO_PICKUPS && (
              <StatusBadge label="All bags here" tone="success" />
            )}
          </>
        }
        actions={
          canManage && (
            <Button
              size="sm"
              onClick={() => setIsPackModalOpen(true)}
              disabled={!isEveryBagInspected}
            >
              Pack parcel
            </Button>
          )
        }
        footer={
          <>
            <ul className="space-y-2">
              {pickupsAtHub.map((pickup) => {
                const isScannedBag = pickup.fulfilmentGroupId === scannedGroupId;
                return (
                  <li
                    key={pickup.fulfilmentGroupId}
                    aria-current={isScannedBag ? "true" : undefined}
                    className={cn(
                      "flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 p-3 text-sm",
                      isScannedBag && "border-2 border-primary",
                    )}
                  >
                    <div>
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-foreground">{pickup.brandName}</span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {pickup.bagTagCode ?? "No sticker"}
                        </span>
                        {isScannedBag && (
                          <Badge tone="success" showDot={false}>
                            Scanned bag
                          </Badge>
                        )}
                      </p>
                      <p className="text-muted-foreground">
                        {pickup.items
                          .map(
                            ({ productName, sizeLabel, units }) =>
                              `${productName} · ${sizeLabel} × ${units}`,
                          )
                          .join(", ")}
                      </p>
                    </div>
                    {pickup.isInspected ? (
                      <Badge tone="positive" showDot={false}>
                        Inspected
                      </Badge>
                    ) : (
                      canManage && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setPickupBeingInspected(pickup)}
                        >
                          Inspect
                        </Button>
                      )
                    )}
                  </li>
                );
              })}
            </ul>

            {otherPickups.length > NO_PICKUPS && (
              <p className="mt-3 text-sm text-muted-foreground">
                Other bags:{" "}
                {otherPickups
                  .map(({ brandName, pickupStatus }) =>
                    pickupStatus
                      ? `${brandName} (${PICKUP_STATUS_LABELS[pickupStatus]})`
                      : brandName,
                  )
                  .join(", ")}
              </p>
            )}
            {!isEveryBagInspected && (
              <p className="mt-2 text-xs text-muted-foreground">
                Inspect every bag before packing.
              </p>
            )}
          </>
        }
      />

      {pickupBeingInspected && (
        <InspectionModal
          pickup={pickupBeingInspected}
          onClose={() => setPickupBeingInspected(null)}
        />
      )}
      {isPackModalOpen && (
        <PackParcelModal order={order} onClose={() => setIsPackModalOpen(false)} />
      )}
    </article>
  );
};
