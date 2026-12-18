import { zodResolver } from "@hookform/resolvers/zod";
import {
  Button,
  Form,
  FormBanner,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Modal,
  Textarea,
} from "@outfiqe/design-system";
import { useId } from "react";
import { useForm } from "react-hook-form";

import { getBrandActionErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";
import { LocationTreePicker } from "@/features/locations";
import { FORM_VALIDATION_MODE } from "@/lib/formValidation";

import type { PickupLocation } from "../api/pickupLocationsSchemas";
import {
  MAP_PIN_EXAMPLE,
  PICKUP_LOCATION_FIELD_LIMIT,
} from "../constants/pickupLocations.constants";
import { useSavePickupLocation } from "../hooks/usePickupLocationMutations";
import {
  pickupLocationFormSchema,
  type PickupLocationFormValues,
} from "../schemas/pickupLocationForm.schema";
import {
  keepOnlyLatestLocation,
  toPickupLocationFormValues,
  toPickupLocationRequestBody,
} from "../utils/pickupLocationForm.utils";

type PickupLocationFormModalProps = {
  pickupLocation?: PickupLocation;
  onClose: () => void;
};

export const PickupLocationFormModal = ({
  pickupLocation,
  onClose,
}: PickupLocationFormModalProps) => {
  const title = pickupLocation ? "Edit pickup location" : "Add pickup location";
  const formId = useId();
  const mapPinHintId = `${formId}-map-pin-hint`;
  const savePickupLocation = useSavePickupLocation(pickupLocation?.id ?? null);
  const form = useForm<PickupLocationFormValues>({
    resolver: zodResolver(pickupLocationFormSchema),
    defaultValues: toPickupLocationFormValues(pickupLocation),
    mode: FORM_VALIDATION_MODE,
  });

  const submitPickupLocation = form.handleSubmit((values) =>
    savePickupLocation.mutate(toPickupLocationRequestBody(values), { onSuccess: onClose }),
  );

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} isLoading={savePickupLocation.isPending}>
            Save location
          </Button>
        </div>
      }
    >
      <Form {...form}>
        <form id={formId} onSubmit={submitPickupLocation} noValidate className="space-y-4">
          {savePickupLocation.isError && (
            <FormBanner>{getBrandActionErrorMessage(savePickupLocation.error)}</FormBanner>
          )}

          <FormField
            control={form.control}
            name="label"
            render={({ field }) => (
              <FormItem className="mt-0 space-y-1.5">
                <FormLabel>Location name</FormLabel>
                <FormControl>
                  <Input placeholder="Studio, Warehouse" autoComplete="off" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="contactName"
              render={({ field }) => (
                <FormItem className="mt-0 space-y-1.5">
                  <FormLabel>Contact person</FormLabel>
                  <FormControl>
                    <Input autoComplete="off" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="contactPhone"
              render={({ field }) => (
                <FormItem className="mt-0 space-y-1.5">
                  <FormLabel>Contact phone</FormLabel>
                  <FormControl>
                    <Input type="tel" autoComplete="off" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="locations"
            render={({ field }) => (
              <FormItem className="mt-0 space-y-1.5">
                <FormLabel>Where is the pickup?</FormLabel>
                <LocationTreePicker
                  selectedLocations={field.value}
                  onChange={(selectedLocations) =>
                    field.onChange(keepOnlyLatestLocation(selectedLocations))
                  }
                />
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="address"
            render={({ field }) => (
              <FormItem className="mt-0 space-y-1.5">
                <FormLabel>Address</FormLabel>
                <FormControl>
                  <Input
                    placeholder="Tole, area and ward (e.g. Baseni, Ward 5), shop number"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="landmark"
            render={({ field }) => (
              <FormItem className="mt-0 space-y-1.5">
                <FormLabel>Landmark (optional)</FormLabel>
                <FormControl>
                  <Input
                    placeholder="Opposite the temple gate"
                    maxLength={PICKUP_LOCATION_FIELD_LIMIT.LANDMARK_MAX}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="mapPin"
            render={({ field }) => (
              <FormItem className="mt-0 space-y-1.5">
                <FormLabel>Map pin (optional)</FormLabel>
                <FormControl>
                  <Input
                    placeholder={MAP_PIN_EXAMPLE}
                    inputMode="decimal"
                    aria-describedby={mapPinHintId}
                    {...field}
                  />
                </FormControl>
                <p id={mapPinHintId} className="mt-1 text-xs text-muted-foreground">
                  In Google Maps, press and hold the location and copy the numbers shown. Riders
                  find you faster with a pin.
                </p>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="openingNote"
            render={({ field }) => (
              <FormItem className="mt-0 space-y-1.5">
                <FormLabel>Opening hours note (optional)</FormLabel>
                <FormControl>
                  <Textarea
                    rows={2}
                    placeholder="Closed on Saturdays"
                    maxLength={PICKUP_LOCATION_FIELD_LIMIT.OPENING_NOTE_MAX}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </form>
      </Form>
    </Modal>
  );
};
