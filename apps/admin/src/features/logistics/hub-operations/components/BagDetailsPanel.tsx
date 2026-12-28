import { formatDate } from "@outfiqe/utils";

import { PARCEL_STATUS_DESCRIPTION } from "../../shipments/constants/parcelLabels";
import type { BagLookup } from "../api/hubOperationsSchemas";
import { PICKUP_STATUS_LABELS } from "../constants/hubOperationLabels";

const NO_REFUNDED_UNITS = 0;
const SHORT_ORDER_ID_START = 0;
const SHORT_ORDER_ID_LENGTH = 8;

type BagDetailsPanelProps = { bag: BagLookup };

export const BagDetailsPanel = ({ bag }: BagDetailsPanelProps) => {
  const { brandName, orderId, placedAt, bagTagCode, pickupStatus, items, parcel } = bag;

  return (
    <article aria-labelledby="bag-details-heading" className="rounded-xl border border-border p-4">
      <h2 id="bag-details-heading" className="font-display text-base font-bold text-foreground">
        What&apos;s in this bag
      </h2>
      <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[max-content_1fr]">
        <dt className="text-muted-foreground">Brand</dt>
        <dd className="text-foreground">{brandName}</dd>
        <dt className="text-muted-foreground">Order</dt>
        <dd className="text-foreground">
          {orderId.slice(SHORT_ORDER_ID_START, SHORT_ORDER_ID_LENGTH).toUpperCase()} · placed{" "}
          {formatDate(placedAt)}
        </dd>
        <dt className="text-muted-foreground">Sticker</dt>
        <dd className="font-mono text-foreground">{bagTagCode ?? "No sticker"}</dd>
        <dt className="text-muted-foreground">Stage</dt>
        <dd className="text-foreground">
          {pickupStatus ? PICKUP_STATUS_LABELS[pickupStatus] : "Sent by the brand"}
        </dd>
        {parcel && (
          <>
            <dt className="text-muted-foreground">Parcel</dt>
            <dd className="text-foreground">
              <span className="font-mono">{parcel.displayTrackingCode}</span> ·{" "}
              {PARCEL_STATUS_DESCRIPTION[parcel.status].label}
              {parcel.deliveredAt && ` · delivered ${formatDate(parcel.deliveredAt)}`}
            </dd>
          </>
        )}
      </dl>
      <ul className="mt-3 list-disc pl-5 text-sm text-foreground">
        {items.map(({ productName, sizeLabel, qty, refundedQty }, itemIndex) => (
          <li key={`${productName}-${sizeLabel}-${itemIndex}`}>
            {productName} · {sizeLabel} × {qty}
            {refundedQty > NO_REFUNDED_UNITS && ` (${refundedQty} refunded)`}
          </li>
        ))}
      </ul>
    </article>
  );
};
