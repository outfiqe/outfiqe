import { RecordRow, StatusBadge } from "@outfiqe/components";
import { Button, toast } from "@outfiqe/design-system";
import { formatRupees } from "@outfiqe/utils";
import { Link } from "@tanstack/react-router";
import { Copy } from "lucide-react";
import { useState } from "react";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";

import type { ShipmentStatusValue } from "../../hub-operations/api/hubOperationsSchemas";
import type { ParcelSummary } from "../api/parcelsSchemas";
import { PARCEL_STATUS_DESCRIPTION } from "../constants/parcelLabels";
import { isParcelWaitingForBooking } from "../utils/parcelNextStep.utils";
import { ParcelBookingActions } from "./ParcelBookingActions";
import { ParcelNextStep } from "./ParcelNextStep";
import { RebookParcelModal } from "./RebookParcelModal";

const NOTHING_TO_COLLECT = 0;
const AT_HUB_STATUS: ShipmentStatusValue = "PACKED";

type ParcelCardProps = { parcel: ParcelSummary; canManage: boolean };

export const ParcelCard = ({ parcel, canManage }: ParcelCardProps) => {
  const [isRebookModalOpen, setIsRebookModalOpen] = useState(false);
  const {
    shipmentId,
    trackingCode,
    displayTrackingCode,
    status,
    codAmountToCollect,
    isLabelUpToDate,
    recipientName,
    city,
    booking,
  } = parcel;
  const isAtHub = status === AT_HUB_STATUS;
  const isWaitingForBooking = isParcelWaitingForBooking(parcel);

  const copyParcelCode = async () => {
    try {
      await navigator.clipboard.writeText(trackingCode);
      toast.success("Parcel code copied.");
    } catch {
      toast.error("Couldn't copy. Select the code and copy it by hand.");
    }
  };

  return (
    <>
      <RecordRow
        href={`/logistics/parcels/${shipmentId}`}
        LinkComponent={brandPlatformComponents.LinkComponent}
        title={<span className="font-mono text-base tracking-widest">{displayTrackingCode}</span>}
        details={
          <>
            <span className="block">
              {recipientName} · {city}
              {codAmountToCollect > NOTHING_TO_COLLECT
                ? ` · collect ${formatRupees(codAmountToCollect)}`
                : " · prepaid"}
            </span>
            <span className="block">
              {booking
                ? `${booking.partnerName}${booking.partnerReference ? ` · ${booking.partnerReference}` : " · not booked yet"}`
                : "No delivery partner chosen"}
            </span>
          </>
        }
        trailing={
          <>
            <StatusBadge {...PARCEL_STATUS_DESCRIPTION[status]} />
            {isAtHub && !isLabelUpToDate && (
              <StatusBadge label="Label needs printing" tone="negative" />
            )}
          </>
        }
        actions={
          <>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void copyParcelCode()}
              aria-label={`Copy parcel code ${displayTrackingCode}`}
            >
              <Copy className="size-4" />
            </Button>
            {isAtHub && (
              <Button asChild size="sm" variant="outline">
                <Link to="/logistics/parcels/$shipmentId/label" params={{ shipmentId }}>
                  Print label
                </Link>
              </Button>
            )}
            {canManage && isAtHub && (
              <Button size="sm" variant="outline" onClick={() => setIsRebookModalOpen(true)}>
                {booking ? "Change partner" : "Choose partner"}
              </Button>
            )}
          </>
        }
        footer={
          <div className="space-y-2">
            <ParcelNextStep parcel={parcel} />
            {canManage && isWaitingForBooking && booking && (
              <div className="flex flex-wrap items-end gap-2">
                <ParcelBookingActions shipmentId={shipmentId} booking={booking} />
              </div>
            )}
          </div>
        }
      />

      {isRebookModalOpen && (
        <RebookParcelModal
          shipmentId={shipmentId}
          currentPartnerId={booking?.partnerId ?? null}
          onClose={() => setIsRebookModalOpen(false)}
        />
      )}
    </>
  );
};
