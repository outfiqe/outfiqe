import { Badge, Button, ConfirmModal, FormBanner } from "@outfiqe/design-system";
import { useState } from "react";

import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";

import type { PickupLocation } from "../api/pickupLocationsSchemas";
import { PICKUP_COVERAGE_MESSAGE } from "../constants/pickupLocations.constants";
import {
  useMakePickupLocationDefault,
  useRemovePickupLocation,
} from "../hooks/usePickupLocationMutations";
import { googleMapsLinkFor } from "../utils/pickupLocationForm.utils";
import { PickupLocationFormModal } from "./PickupLocationFormModal";

export const PickupLocationCard = ({ pickupLocation }: { pickupLocation: PickupLocation }) => {
  const {
    id,
    label,
    contactName,
    contactPhone,
    address,
    landmark,
    city,
    latitude,
    longitude,
    openingNote,
    isDefault,
    isCoveredByOutfiqePickup,
  } = pickupLocation;
  const makeDefault = useMakePickupLocationDefault();
  const removeLocation = useRemovePickupLocation();
  const [isEditing, setIsEditing] = useState(false);
  const [isConfirmingRemoval, setIsConfirmingRemoval] = useState(false);
  const failedAction = [makeDefault, removeLocation].find(({ isError }) => isError);

  return (
    <li className="break-words rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold text-foreground">{label}</h2>
        {isDefault && (
          <Badge tone="positive" showDot={false}>
            Main
          </Badge>
        )}
        <Badge tone={isCoveredByOutfiqePickup ? "positive" : "neutral"} showDot={false}>
          {isCoveredByOutfiqePickup ? "Outfiqe pickup" : "No pickup here yet"}
        </Badge>
      </div>
      <p className="mt-1 text-sm text-foreground">
        {contactName} · {contactPhone}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        {address}, {city}
        {landmark ? ` (${landmark})` : ""}
      </p>
      {openingNote && <p className="text-sm text-muted-foreground">{openingNote}</p>}
      {latitude !== null && longitude !== null && (
        <a
          href={googleMapsLinkFor({ latitude, longitude })}
          target="_blank"
          rel="noreferrer"
          className="mt-1 inline-block text-sm font-medium text-primary-strong underline-offset-4 hover:underline"
        >
          Open the map pin
        </a>
      )}
      <p className="mt-2 text-xs text-muted-foreground">
        {isCoveredByOutfiqePickup
          ? PICKUP_COVERAGE_MESSAGE.COVERED
          : PICKUP_COVERAGE_MESSAGE.NOT_COVERED}
      </p>

      {failedAction && (
        <div className="mt-3">
          <FormBanner>{getBrandActionErrorMessage(failedAction.error)}</FormBanner>
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {!isDefault && (
          <Button
            variant="outline"
            size="sm"
            isLoading={makeDefault.isPending}
            onClick={() => makeDefault.mutate(id)}
          >
            Make main
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}>
          Edit
        </Button>
        <Button variant="outline" size="sm" onClick={() => setIsConfirmingRemoval(true)}>
          Remove
        </Button>
      </div>

      {isEditing && (
        <PickupLocationFormModal
          pickupLocation={pickupLocation}
          onClose={() => setIsEditing(false)}
        />
      )}
      <ConfirmModal
        open={isConfirmingRemoval}
        title="Remove this pickup location?"
        description={`Orders already placed keep the address they were collected from.${
          isDefault ? " Your oldest other location becomes the main one." : ""
        }`}
        confirmLabel="Remove"
        cancelLabel="Keep it"
        destructive
        isPending={removeLocation.isPending}
        onConfirm={() =>
          removeLocation.mutate(id, { onSettled: () => setIsConfirmingRemoval(false) })
        }
        onCancel={() => setIsConfirmingRemoval(false)}
      />
    </li>
  );
};
