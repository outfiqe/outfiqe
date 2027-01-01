"use client";

import type { PickupLocation } from "@outfiqe/client";
import { BrandPickupLocationFormModal } from "@outfiqe/components";
import { FormControl } from "@outfiqe/design-system";
import { useSavePickupLocation } from "@outfiqe/hooks";

import { LocationPicker } from "@/features/locations";
import { getErrorMessage } from "@/shared/lib/errorMessages";

import { pickupLocationsApi } from "../api/pickupLocationsApi";

type PickupLocationFormModalProps = {
  pickupLocation?: PickupLocation;
  onClose: () => void;
};

export const PickupLocationFormModal = ({
  pickupLocation,
  onClose,
}: PickupLocationFormModalProps) => {
  const { mutate, isPending, error } = useSavePickupLocation(
    pickupLocationsApi,
    pickupLocation?.id ?? null,
  );

  return (
    <BrandPickupLocationFormModal
      pickupLocation={pickupLocation}
      isSaving={isPending}
      errorMessage={error && getErrorMessage(error)}
      renderPlacePicker={({ ref, name, value, onChange, onBlur }) => (
        <FormControl>
          <LocationPicker
            limitsToDeliverablePlaces={false}
            ref={ref}
            name={name}
            value={value ?? null}
            onChange={onChange}
            onBlur={onBlur}
          />
        </FormControl>
      )}
      onSave={(body) => mutate(body, { onSuccess: onClose })}
      onClose={onClose}
    />
  );
};
