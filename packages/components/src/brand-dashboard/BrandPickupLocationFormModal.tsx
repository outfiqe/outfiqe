"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  MAP_PIN_EXAMPLE,
  PICKUP_LOCATION_FIELD_LIMIT,
  type PickupLocation,
  pickupLocationFormSchema,
  type PickupLocationFormValues,
  type PickupLocationRequestBody,
  toPickupLocationFormValues,
  toPickupLocationRequestBody,
} from "@outfiqe/client";
import {
  Button,
  Form,
  FormBanner,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Modal,
  Textarea,
} from "@outfiqe/design-system";
import { type ReactNode, useId } from "react";
import { type ControllerRenderProps, useForm } from "react-hook-form";

const FIELD_CLASS_NAME = "mt-0 space-y-1.5";

export type PickupPlaceField = ControllerRenderProps<PickupLocationFormValues, "place">;

type BrandPickupLocationFormModalProps = {
  pickupLocation?: PickupLocation;
  isSaving: boolean;
  errorMessage: string | null;
  renderPlacePicker: (placeField: PickupPlaceField) => ReactNode;
  onSave: (body: PickupLocationRequestBody) => void;
  onClose: () => void;
};

export const BrandPickupLocationFormModal = ({
  pickupLocation,
  isSaving,
  errorMessage,
  renderPlacePicker,
  onSave,
  onClose,
}: BrandPickupLocationFormModalProps) => {
  const formId = useId();
  const form = useForm<PickupLocationFormValues>({
    resolver: zodResolver(pickupLocationFormSchema),
    defaultValues: toPickupLocationFormValues(pickupLocation),
    mode: "onTouched",
  });
  const { control } = form;

  const submitPickupLocation = form.handleSubmit((formValues) =>
    onSave(toPickupLocationRequestBody(formValues)),
  );

  return (
    <Modal
      open
      onClose={onClose}
      title={pickupLocation ? "Edit pickup location" : "Add pickup location"}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" disabled={isSaving} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} isLoading={isSaving}>
            Save location
          </Button>
        </div>
      }
    >
      <Form {...form}>
        <form id={formId} onSubmit={submitPickupLocation} noValidate className="space-y-4">
          {errorMessage && <FormBanner>{errorMessage}</FormBanner>}

          <FormField
            control={control}
            name="label"
            render={({ field }) => (
              <FormItem className={FIELD_CLASS_NAME}>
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
              control={control}
              name="contactName"
              render={({ field }) => (
                <FormItem className={FIELD_CLASS_NAME}>
                  <FormLabel>Contact person</FormLabel>
                  <FormControl>
                    <Input autoComplete="off" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={control}
              name="contactPhone"
              render={({ field }) => (
                <FormItem className={FIELD_CLASS_NAME}>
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
            control={control}
            name="place"
            render={({ field }) => (
              <FormItem className={FIELD_CLASS_NAME}>
                {renderPlacePicker(field)}
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={control}
            name="address"
            render={({ field }) => (
              <FormItem className={FIELD_CLASS_NAME}>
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
            control={control}
            name="landmark"
            render={({ field }) => (
              <FormItem className={FIELD_CLASS_NAME}>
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
            control={control}
            name="mapPin"
            render={({ field }) => (
              <FormItem className={FIELD_CLASS_NAME}>
                <FormLabel>Map pin (optional)</FormLabel>
                <FormControl>
                  <Input placeholder={MAP_PIN_EXAMPLE} inputMode="decimal" {...field} />
                </FormControl>
                <FormDescription>
                  In Google Maps, press and hold the location and copy the numbers shown. Riders
                  find you faster with a pin.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={control}
            name="openingNote"
            render={({ field }) => (
              <FormItem className={FIELD_CLASS_NAME}>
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
