import { QrCode } from "@outfiqe/components";
import { Link } from "@tanstack/react-router";

import { PICKUP_STATUS, type PickupStatus } from "../api/brandOrdersSchemas";
import { PICKUP_PROGRESS_MESSAGE } from "../constants/brandOrders.constants";

const PICKUP_QR_SIZE_PX = 168;

type PickupHandoverCardProps = {
  fulfilmentGroupId: string;
  pickupStatus: PickupStatus | null;
  pickupCode: string | null;
};

export const PickupHandoverCard = ({
  fulfilmentGroupId,
  pickupStatus,
  pickupCode,
}: PickupHandoverCardProps) => {
  if (pickupStatus === null) return null;
  const progressMessage = PICKUP_PROGRESS_MESSAGE[pickupStatus];

  return (
    <section
      aria-labelledby="pickup-handover-heading"
      className="rounded-2xl border border-primary/30 bg-primary/5 p-4"
    >
      <h2 id="pickup-handover-heading" className="text-sm font-semibold text-foreground">
        Outfiqe delivers this order
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Pack these items, then mark them ready. An Outfiqe rider collects them and we handle the
        delivery, so you don&apos;t need the customer&apos;s details.
      </p>

      {pickupStatus === PICKUP_STATUS.READY_FOR_PICKUP && pickupCode && (
        <div className="mt-4 flex flex-wrap items-center gap-5">
          <QrCode
            value={pickupCode}
            label={`Pickup code ${pickupCode}`}
            size={PICKUP_QR_SIZE_PX}
            className="rounded-lg border border-border"
          />
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Pickup code</p>
            <p className="break-all font-mono text-2xl font-bold tracking-widest text-foreground">
              {pickupCode}
            </p>
            <p className="mt-2 max-w-xs text-sm text-muted-foreground">
              Put the printed slip on or in the bag, or write this code on it. The rider scans it
              before taking the bag.
            </p>
            <Link
              to="/brand/orders/$groupId/pickup-slip"
              params={{ groupId: fulfilmentGroupId }}
              className="mt-2 inline-block cursor-pointer text-sm font-semibold text-primary-strong underline-offset-4 hover:underline"
            >
              Print pickup slip
            </Link>
          </div>
        </div>
      )}

      {progressMessage && (
        <p className="mt-3 text-sm font-medium text-foreground">{progressMessage}</p>
      )}
    </section>
  );
};
