import { Switch } from "@outfiqe/design-system";

import type { LocationChild } from "../api/locationsSchemas";
import { describeDeliveryState } from "../utils/locationDelivery.utils";

type LocationDeliveryControlProps = {
  place: LocationChild;
  blockingAncestor: LocationChild | null;
  canManage: boolean;
  isChangePending: boolean;
  onToggle: (place: LocationChild, isDeliveryEnabled: boolean) => void;
};

export const LocationDeliveryControl = ({
  place,
  blockingAncestor,
  canManage,
  isChangePending,
  onToggle,
}: LocationDeliveryControlProps) => (
  <span className="inline-flex items-center gap-2">
    {canManage && (
      <Switch
        className="scale-75"
        aria-label={`Delivery in ${place.shortName}`}
        checked={place.isDeliveryEnabled}
        disabled={isChangePending}
        onChange={(event) => onToggle(place, event.target.checked)}
      />
    )}
    <span className="text-xs text-muted-foreground">
      {describeDeliveryState(place, blockingAncestor)}
    </span>
  </span>
);
