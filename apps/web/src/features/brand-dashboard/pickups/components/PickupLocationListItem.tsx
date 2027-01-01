"use client";

import type { PickupLocation } from "@outfiqe/client";
import { BrandPickupLocationCard } from "@outfiqe/components";
import { ConfirmModal, toast } from "@outfiqe/design-system";
import { useMakePickupLocationDefault, useRemovePickupLocation } from "@outfiqe/hooks";
import { useState } from "react";

import { getErrorMessage } from "@/shared/lib/errorMessages";

import { pickupLocationsApi } from "../api/pickupLocationsApi";
import { PickupLocationFormModal } from "./PickupLocationFormModal";

export const PickupLocationListItem = ({ pickupLocation }: { pickupLocation: PickupLocation }) => {
  const { id, isDefault } = pickupLocation;
  const makeDefaultPickupLocation = useMakePickupLocationDefault(pickupLocationsApi);
  const removePickupLocation = useRemovePickupLocation(pickupLocationsApi);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isRemoveOpen, setIsRemoveOpen] = useState(false);

  const makeDefault = () =>
    makeDefaultPickupLocation.mutate(id, {
      onError: (error) => toast.error(getErrorMessage(error)),
    });

  const confirmRemove = () =>
    removePickupLocation.mutate(id, {
      onSuccess: () => setIsRemoveOpen(false),
      onError: (error) => toast.error(getErrorMessage(error)),
    });

  return (
    <>
      <BrandPickupLocationCard
        pickupLocation={pickupLocation}
        isMakingMain={makeDefaultPickupLocation.isPending}
        isRemoving={removePickupLocation.isPending}
        onMakeMain={makeDefault}
        onEdit={() => setIsEditOpen(true)}
        onRemove={() => setIsRemoveOpen(true)}
      />

      {isEditOpen && (
        <PickupLocationFormModal
          pickupLocation={pickupLocation}
          onClose={() => setIsEditOpen(false)}
        />
      )}

      <ConfirmModal
        open={isRemoveOpen}
        title="Remove this pickup location?"
        description={`Orders already placed keep the address they were collected from.${
          isDefault ? " Your oldest other location becomes the main one." : ""
        }`}
        confirmLabel="Remove"
        cancelLabel="Keep it"
        destructive
        isPending={removePickupLocation.isPending}
        onConfirm={confirmRemove}
        onCancel={() => setIsRemoveOpen(false)}
      />
    </>
  );
};
