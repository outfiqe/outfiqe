import { RecordRow, StatusBadge } from "@outfiqe/components";
import { Button } from "@outfiqe/design-system";
import { useState } from "react";

import type { Hub } from "../api/hubsSchemas";
import { formatWorkingDays } from "../utils/hubForm.utils";
import { HubFormModal } from "./HubFormModal";
import { HubPickupCoverageModal } from "./HubPickupCoverageModal";

type HubCardProps = {
  hub: Hub;
  canManage: boolean;
};

const NO_PICKUP_COVERAGE = 0;
const NO_SHELF_SPOTS = 0;

export const HubCard = ({ hub, canManage }: HubCardProps) => {
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isPickupCoverageOpen, setIsPickupCoverageOpen] = useState(false);
  const {
    name,
    address,
    city,
    phone,
    timeZone,
    workingDays,
    openTime,
    closeTime,
    pickupRoundTimes,
    readyCutoffMinutes,
    partnerCollectionTime,
    isActive,
    pickupCoverage,
    shelfSpotCount,
  } = hub;

  return (
    <>
      <RecordRow
        title={name}
        details={
          <>
            <span className="block">
              {address}, {city} · {phone}
            </span>
            <span className="block">
              {formatWorkingDays(workingDays)} · {openTime}–{closeTime} ({timeZone})
            </span>
            <span className="block">
              Pickup rounds {pickupRoundTimes.join(", ")} · ready {readyCutoffMinutes} min before ·
              partner collects {partnerCollectionTime}
            </span>
            {shelfSpotCount > NO_SHELF_SPOTS && (
              <span className="block">Shelf spots: {shelfSpotCount}</span>
            )}
            <span className="flex flex-wrap gap-1.5 pt-1">
              {pickupCoverage.length === NO_PICKUP_COVERAGE ? (
                <span>No pickup areas yet.</span>
              ) : (
                pickupCoverage.map(({ locationId, label, isExcluded }) => (
                  <span
                    key={locationId}
                    className="rounded-full bg-muted px-2.5 py-1 text-foreground"
                  >
                    {isExcluded ? `Not ${label}` : label}
                  </span>
                ))
              )}
            </span>
          </>
        }
        trailing={
          <StatusBadge
            label={isActive ? "Open" : "Closed"}
            tone={isActive ? "success" : "neutral"}
          />
        }
        actions={
          canManage && (
            <>
              <Button type="button" variant="outline" size="sm" onClick={() => setIsEditOpen(true)}>
                Edit
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsPickupCoverageOpen(true)}
              >
                Pickup areas
              </Button>
            </>
          )
        }
      />

      {isEditOpen && <HubFormModal hub={hub} onClose={() => setIsEditOpen(false)} />}
      {isPickupCoverageOpen && (
        <HubPickupCoverageModal hub={hub} onClose={() => setIsPickupCoverageOpen(false)} />
      )}
    </>
  );
};
