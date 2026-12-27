import { Badge, Button, cn } from "@outfiqe/design-system";

import { RECORD_CARD_CLASS_NAME } from "../record-list/recordList.constants";
import { PICKUP_COVERAGE_MESSAGE } from "./brandDashboard.constants";
import type { BrandPickupLocationCardLocation } from "./brandDashboard.types";
import { buildMapPinHref } from "./brandDashboard.utils";

type BrandPickupLocationCardProps = {
  pickupLocation: BrandPickupLocationCardLocation;
  isMakingMain: boolean;
  isRemoving: boolean;
  onMakeMain: () => void;
  onEdit: () => void;
  onRemove: () => void;
};

export const BrandPickupLocationCard = ({
  pickupLocation,
  isMakingMain,
  isRemoving,
  onMakeMain,
  onEdit,
  onRemove,
}: BrandPickupLocationCardProps) => {
  const {
    label,
    contactName,
    contactPhone,
    address,
    landmark,
    city,
    openingNote,
    isDefault,
    isCoveredByOutfiqePickup,
  } = pickupLocation;
  const mapPinHref = buildMapPinHref(pickupLocation);

  return (
    <div className={cn(RECORD_CARD_CLASS_NAME, "break-words p-4")}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold text-foreground">{label}</h2>
        {isDefault && (
          <Badge tone="positive" showDot={false}>
            Main
          </Badge>
        )}
        <Badge tone={isCoveredByOutfiqePickup ? "success" : "neutral"} showDot={false}>
          {isCoveredByOutfiqePickup ? "Outfiqe pickup" : "No pickup here yet"}
        </Badge>
      </div>
      <p className="mt-1 text-sm text-foreground">
        {contactName} · {contactPhone}
      </p>
      <p className="mt-1 text-[13px] text-muted-foreground">
        {address}, {city}
        {landmark ? ` (${landmark})` : ""}
      </p>
      {openingNote && <p className="text-[13px] text-muted-foreground">{openingNote}</p>}
      {mapPinHref && (
        <a
          href={mapPinHref}
          target="_blank"
          rel="noreferrer"
          className="mt-1 inline-block text-[13px] font-medium text-primary-strong underline-offset-4 hover:underline"
        >
          Open the map pin
        </a>
      )}
      <p className="mt-2 text-xs text-muted-foreground">
        {isCoveredByOutfiqePickup
          ? PICKUP_COVERAGE_MESSAGE.COVERED
          : PICKUP_COVERAGE_MESSAGE.NOT_COVERED}
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        {!isDefault && (
          <Button variant="outline" size="sm" isLoading={isMakingMain} onClick={onMakeMain}>
            Make main
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={onEdit}>
          Edit
        </Button>
        <Button variant="outline" size="sm" disabled={isRemoving} onClick={onRemove}>
          Remove
        </Button>
      </div>
    </div>
  );
};
