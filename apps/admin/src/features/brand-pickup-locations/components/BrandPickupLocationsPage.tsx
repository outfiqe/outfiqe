import type { PickupLocation } from "@outfiqe/client";
import { BRAND_PAGE_COPY, BrandPickupLocationCard } from "@outfiqe/components";
import { Button, ConfirmModal, FormBanner, Skeleton } from "@outfiqe/design-system";
import { useMakePickupLocationDefault, useRemovePickupLocation } from "@outfiqe/hooks";
import { useState } from "react";

import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";
import { CrmPageHeader } from "@/features/crm/components/CrmPageHeader";
import { getErrorMessage } from "@/lib/errorMessages";

import { pickupLocationsApi } from "../api/pickupLocationsApi";
import { usePickupLocations } from "../hooks/usePickupLocations";
import { PickupLocationFormModal } from "./PickupLocationFormModal";

const ROW_SKELETON_COUNT = 2;

const BrandPickupLocationsPageContent = () => {
  const { data: pickupLocations, isLoading, error } = usePickupLocations();
  const makeDefault = useMakePickupLocationDefault(pickupLocationsApi);
  const removeLocation = useRemovePickupLocation(pickupLocationsApi);
  const [isAdding, setIsAdding] = useState(false);
  const [locationBeingEdited, setLocationBeingEdited] = useState<PickupLocation | null>(null);
  const [locationBeingRemoved, setLocationBeingRemoved] = useState<PickupLocation | null>(null);
  const failedAction = [makeDefault, removeLocation].find(({ isError }) => isError);

  return (
    <div>
      <CrmPageHeader
        title="Pickup locations"
        description={BRAND_PAGE_COPY.PICKUP_LOCATIONS}
        actions={<Button onClick={() => setIsAdding(true)}>Add location</Button>}
      />

      <div className="mt-6 space-y-3">
        {error && <FormBanner>{getErrorMessage(error)}</FormBanner>}
        {failedAction && <FormBanner>{getBrandActionErrorMessage(failedAction.error)}</FormBanner>}
        {isLoading && (
          <div role="status" aria-label="Loading pickup locations" className="space-y-3">
            {Array.from({ length: ROW_SKELETON_COUNT }, (_unused, rowIndex) => (
              <Skeleton key={rowIndex} className="h-40 w-full rounded-2xl" />
            ))}
          </div>
        )}
        {pickupLocations && pickupLocations.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            No pickup location yet. Add the address where you hand over parcels.
          </p>
        )}
        {pickupLocations && pickupLocations.length > 0 && (
          <ul className="space-y-3">
            {pickupLocations.map((pickupLocation) => {
              const { id } = pickupLocation;
              return (
                <li key={id}>
                  <BrandPickupLocationCard
                    pickupLocation={pickupLocation}
                    isMakingMain={makeDefault.isPending && makeDefault.variables === id}
                    isRemoving={removeLocation.isPending && removeLocation.variables === id}
                    onMakeMain={() => makeDefault.mutate(id)}
                    onEdit={() => setLocationBeingEdited(pickupLocation)}
                    onRemove={() => setLocationBeingRemoved(pickupLocation)}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {isAdding && <PickupLocationFormModal onClose={() => setIsAdding(false)} />}
      {locationBeingEdited && (
        <PickupLocationFormModal
          pickupLocation={locationBeingEdited}
          onClose={() => setLocationBeingEdited(null)}
        />
      )}
      <ConfirmModal
        open={locationBeingRemoved !== null}
        title="Remove this pickup location?"
        description={`Orders already placed keep the address they were collected from.${
          locationBeingRemoved?.isDefault ? " Your oldest other location becomes the main one." : ""
        }`}
        confirmLabel="Remove"
        cancelLabel="Keep it"
        destructive
        isPending={removeLocation.isPending}
        onConfirm={() => {
          if (!locationBeingRemoved) return;
          removeLocation.mutate(locationBeingRemoved.id, {
            onSettled: () => setLocationBeingRemoved(null),
          });
        }}
        onCancel={() => setLocationBeingRemoved(null)}
      />
    </div>
  );
};

export const BrandPickupLocationsPage = () => (
  <BrandPermissionGate permission={BRAND_PERMISSION.PICKUP_LOCATIONS_MANAGE}>
    <BrandPickupLocationsPageContent />
  </BrandPermissionGate>
);
