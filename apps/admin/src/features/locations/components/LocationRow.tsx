import { Badge, Button } from "@outfiqe/design-system";
import { useEffect, useRef } from "react";

import type { LocationChild } from "../api/locationsSchemas";
import { LOCATION_LEVEL_LABELS } from "../constants/location.constants";
import { hasDeliverySwitch } from "../utils/locationDelivery.utils";
import { isStaffAddedArea } from "../utils/locationLevels.utils";
import { LocationDeliveryControl } from "./LocationDeliveryControl";

const FOCUSABLE_PROGRAMMATICALLY = -1;

type LocationRowProps = {
  place: LocationChild;
  canManageAreas: boolean;
  blockingAncestor: LocationChild | null;
  isHighlighted: boolean;
  isChangePending: boolean;
  isDeliveryChangePending: boolean;
  onOpen: (place: LocationChild) => void;
  onRename: (place: LocationChild) => void;
  onDeactivate: (place: LocationChild) => void;
  onReactivate: (place: LocationChild) => void;
  onToggleDelivery: (place: LocationChild, isDeliveryEnabled: boolean) => void;
};

export const LocationRow = ({
  place,
  canManageAreas,
  blockingAncestor,
  isHighlighted,
  isChangePending,
  isDeliveryChangePending,
  onOpen,
  onRename,
  onDeactivate,
  onReactivate,
  onToggleDelivery,
}: LocationRowProps) => {
  const isInactive = !place.isActive;
  const isArea = isStaffAddedArea(place.level);
  const canEditArea = canManageAreas && isArea;
  const rowRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (!isHighlighted) return;
    rowRef.current?.scrollIntoView?.({ block: "center" });
    rowRef.current?.focus();
  }, [isHighlighted]);

  return (
    <li
      ref={rowRef}
      tabIndex={FOCUSABLE_PROGRAMMATICALLY}
      data-highlighted={isHighlighted || undefined}
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 outline-none transition-shadow ${isHighlighted ? "border-primary ring-2 ring-primary" : "border-border"} ${isInactive ? "opacity-60" : ""}`}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium text-foreground">{place.shortName}</p>
          <Badge showDot={false}>{LOCATION_LEVEL_LABELS[place.level]}</Badge>
          {isInactive && <Badge showDot={false}>Inactive</Badge>}
          {!isArea && <span className="text-xs text-muted-foreground">Official, read-only</span>}
        </div>
        {place.nameNe && <p className="mt-0.5 text-xs text-muted-foreground">{place.nameNe}</p>}
        {hasDeliverySwitch(place.level) && (
          <div className="mt-1">
            <LocationDeliveryControl
              place={place}
              blockingAncestor={blockingAncestor}
              canManage={canManageAreas}
              isChangePending={isDeliveryChangePending}
              onToggle={onToggleDelivery}
            />
          </div>
        )}
      </div>
      <div className="flex shrink-0 gap-2">
        {!isInactive && (
          <Button
            variant="outline"
            size="sm"
            aria-label={`Open ${place.shortName}`}
            onClick={() => onOpen(place)}
          >
            Open
          </Button>
        )}
        {canEditArea && !isInactive && (
          <Button
            variant="outline"
            size="sm"
            aria-label={`Rename ${place.shortName}`}
            onClick={() => onRename(place)}
          >
            Rename
          </Button>
        )}
        {canEditArea && !isInactive && (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Deactivate ${place.shortName}`}
            disabled={isChangePending}
            onClick={() => onDeactivate(place)}
          >
            Deactivate
          </Button>
        )}
        {canEditArea && isInactive && (
          <Button
            variant="outline"
            size="sm"
            aria-label={`Reactivate ${place.shortName}`}
            disabled={isChangePending}
            onClick={() => onReactivate(place)}
          >
            Reactivate
          </Button>
        )}
      </div>
    </li>
  );
};
