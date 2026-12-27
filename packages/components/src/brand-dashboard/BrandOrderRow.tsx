import { formatDate, formatOrderReference } from "@outfiqe/utils";

import { StatusBadge } from "../record-list/StatusBadge";
import type { BrandOrderRowShipment, BrandPlatformComponents } from "./brandDashboard.types";
import { describeItemCount, describeShipmentStatus } from "./brandDashboard.utils";
import { BrandListRow } from "./BrandListRow";

const FIRST_ITEM = 1;
const NO_OTHER_ITEMS = 0;

type BrandOrderRowProps = BrandPlatformComponents & {
  shipment: BrandOrderRowShipment;
  href: string;
};

export const BrandOrderRow = ({ shipment, href, ...platformComponents }: BrandOrderRowProps) => {
  const {
    orderId,
    orderCreatedAt,
    itemCount,
    totalQty,
    firstItemProductName,
    firstItemImageUrl,
    shipToCity,
    trackingNumber,
    cancellationRequestedAt,
  } = shipment;
  const otherItemCount = itemCount - FIRST_ITEM;

  return (
    <BrandListRow
      {...platformComponents}
      href={href}
      imageUrl={firstItemImageUrl}
      title={
        otherItemCount > NO_OTHER_ITEMS
          ? `${firstItemProductName} + ${otherItemCount} more`
          : firstItemProductName
      }
      details={
        <>
          <span className="block">
            {describeItemCount(totalQty)} · Ship to {shipToCity}
          </span>
          <span className="block">
            Order {formatOrderReference(orderId)} · {formatDate(orderCreatedAt)}
            {trackingNumber ? ` · ${trackingNumber}` : ""}
          </span>
        </>
      }
      trailing={
        <>
          <StatusBadge {...describeShipmentStatus(shipment)} />
          {cancellationRequestedAt && (
            <span className="text-[11px] font-medium text-destructive">Cancellation requested</span>
          )}
        </>
      }
    />
  );
};
