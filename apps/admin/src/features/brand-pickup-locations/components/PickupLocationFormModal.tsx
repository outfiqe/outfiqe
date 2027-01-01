import type { PickupLocation } from "@outfiqe/client";
import { BrandPickupLocationFormModal } from "@outfiqe/components";
import { FormLabel } from "@outfiqe/design-system";
import { useSavePickupLocation } from "@outfiqe/hooks";

import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";
import { LocationTreePicker } from "@/features/locations";

import { pickupLocationsApi } from "../api/pickupLocationsApi";
import { toPickupPlace, toSelectedLocations } from "../utils/pickupPlace.utils";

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
      errorMessage={error && getBrandActionErrorMessage(error)}
      renderPlacePicker={({ value, onChange }) => (
        <>
          <FormLabel>Where is the pickup?</FormLabel>
          <LocationTreePicker
            selectedLocations={toSelectedLocations(value)}
            onChange={(selectedLocations) => onChange(toPickupPlace(selectedLocations))}
          />
        </>
      )}
      onSave={(body) => mutate(body, { onSuccess: onClose })}
      onClose={onClose}
    />
  );
};
