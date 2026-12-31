import { zodResolver } from "@hookform/resolvers/zod";
import {
  Badge,
  Button,
  ConfirmModal,
  Form,
  FormBanner,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Modal,
  Skeleton,
  toast,
} from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { formatRupees } from "@outfiqe/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm, type UseFormReturn } from "react-hook-form";

import { SkeletonButton } from "@/components/SkeletonControls";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { LocationTreePicker } from "@/features/locations";
import { getErrorMessage } from "@/lib/errorMessages";
import { FORM_VALIDATION_MODE } from "@/lib/formValidation";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { DEFAULT_SKELETON_ROW_COUNT } from "@/lib/skeletons";

import {
  type DeliveryZoneInput,
  deliveryZonesApi,
  type UpdateDeliveryZoneInput,
} from "../api/deliveryZonesApi";
import type { DeliveryZone } from "../api/deliveryZonesSchemas";
import { DELIVERY_ZONE_HISTORY_QUERY_KEY } from "../hooks/useDeliveryZoneHistory";
import { EMPTY_ZONE_FORM, zoneFormSchema, type ZoneFormValues } from "../schemas/zoneForm.schema";
import {
  applyDefaultZoneInCache,
  removeZoneFromCache,
  upsertZoneInCache,
  ZONES_QUERY_KEY,
} from "../utils/deliveryZonesCacheUpdate";
import { formatDeliveryDays } from "../utils/formatDeliveryDays";

const LABEL_CLASS = "text-xs font-normal text-muted-foreground";

const optionalDays = (raw: string): number | null => (raw === "" ? null : Number(raw));

const toZoneInput = (values: ZoneFormValues): DeliveryZoneInput => ({
  name: values.name.trim(),
  locationIds: values.locations.map(({ id }) => id),
  standardDeliveryFee: Number(values.standardDeliveryFee),
  freeDeliveryThreshold: Number(values.freeDeliveryThreshold),
  codHandlingFee: Number(values.codHandlingFee),
  minDeliveryDays: optionalDays(values.minDeliveryDays),
  maxDeliveryDays: optionalDays(values.maxDeliveryDays),
});

const formValuesForZone = (zone: DeliveryZone): ZoneFormValues => ({
  name: zone.name,
  locations: zone.locations.map(({ id, label }) => ({ id, label })),
  standardDeliveryFee: String(zone.standardDeliveryFee),
  freeDeliveryThreshold: String(zone.freeDeliveryThreshold),
  codHandlingFee: String(zone.codHandlingFee),
  minDeliveryDays: zone.minDeliveryDays === null ? "" : String(zone.minDeliveryDays),
  maxDeliveryDays: zone.maxDeliveryDays === null ? "" : String(zone.maxDeliveryDays),
});

type NumberFieldName =
  | "standardDeliveryFee"
  | "freeDeliveryThreshold"
  | "codHandlingFee"
  | "minDeliveryDays"
  | "maxDeliveryDays";

type ZoneFieldsProps = {
  form: UseFormReturn<ZoneFormValues>;
  otherZonesLocationIds: string[];
};

const ZoneFields = ({ form, otherZonesLocationIds }: ZoneFieldsProps) => {
  const feeField = (name: NumberFieldName, label: string, widthClass: string) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className={`mt-0 ${widthClass} space-y-1.5`}>
          <FormLabel className={LABEL_CLASS}>{label}</FormLabel>
          <FormControl>
            <Input inputMode="numeric" {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  return (
    <div className="space-y-3">
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem className="mt-0 w-64 space-y-1.5">
            <FormLabel className={LABEL_CLASS}>Zone name</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="locations"
        render={({ field }) => (
          <FormItem className="mt-0 space-y-1.5">
            <FormLabel className={LABEL_CLASS}>Places</FormLabel>
            <LocationTreePicker
              selectedLocations={field.value}
              onChange={field.onChange}
              disabledLocationIds={otherZonesLocationIds}
            />
            <FormMessage />
          </FormItem>
        )}
      />
      <div className="flex flex-wrap items-start gap-3">
        {feeField("standardDeliveryFee", "Standard delivery fee (Rs.)", "w-40")}
        {feeField("freeDeliveryThreshold", "Free delivery threshold (Rs.)", "w-44")}
        {feeField("codHandlingFee", "COD handling fee (Rs.)", "w-36")}
      </div>
      <div className="flex flex-wrap items-start gap-3">
        {feeField("minDeliveryDays", "Shortest delivery (working days)", "w-48")}
        {feeField("maxDeliveryDays", "Longest delivery (working days)", "w-48")}
      </div>
    </div>
  );
};

type EditZoneModalProps = {
  zone: DeliveryZone;
  otherZonesLocationIds: string[];
  onClose: () => void;
};

const EditZoneModal = ({ zone, otherZonesLocationIds, onClose }: EditZoneModalProps) => {
  const queryClient = useQueryClient();
  const form = useForm<ZoneFormValues>({
    resolver: zodResolver(zoneFormSchema),
    defaultValues: formValuesForZone(zone),
    mode: FORM_VALIDATION_MODE,
  });

  const update = useApiMutation({
    mutationFn: (input: UpdateDeliveryZoneInput) => deliveryZonesApi.update(zone.id, input),
    invalidateKeys: [DELIVERY_ZONE_HISTORY_QUERY_KEY],
    successMessage: "Delivery zone saved.",
    onSuccess: (updatedZone) => {
      upsertZoneInCache(queryClient, updatedZone);
      onClose();
    },
  });

  const submitZone = form.handleSubmit((values) => update.mutate(toZoneInput(values)));

  return (
    <Modal open onClose={onClose} title="Edit delivery zone">
      <Form {...form}>
        <form onSubmit={submitZone} noValidate className="space-y-4">
          <ZoneFields form={form} otherZonesLocationIds={otherZonesLocationIds} />
          {update.isError && <FormBanner>{getErrorMessage(update.error)}</FormBanner>}
          <Button type="submit" isLoading={update.isPending}>
            Save changes
          </Button>
        </form>
      </Form>
    </Modal>
  );
};

const ZONE_PLACE_CHIP_COUNT = 3;

const listLocationIdsOfZones = (zones: DeliveryZone[], excludedZoneId: string | null): string[] =>
  zones
    .filter((zone) => zone.id !== excludedZoneId)
    .flatMap((zone) => zone.locations.map(({ id }) => id));

const ZoneRowSkeleton = () => (
  <div className="rounded-xl border border-border bg-card p-4" aria-hidden>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <Skeleton className="h-6 w-40" />
        <Skeleton className="mt-1 h-5 w-96 max-w-full" />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {Array.from({ length: ZONE_PLACE_CHIP_COUNT }, (_unused, chipIndex) => (
            <Skeleton key={chipIndex} className="h-6 w-16 rounded-full" />
          ))}
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <SkeletonButton size="sm" label="Set as default" />
        <SkeletonButton size="sm" label="Edit" />
        <SkeletonButton size="sm" variant="ghost" label="Delete" />
      </div>
    </div>
  </div>
);

export const DeliveryZonesSection = () => {
  const queryClient = useQueryClient();
  const { canUse } = usePlatformPermissions();
  const canManageZones = canUse(PLATFORM_MANAGE_PERMISSION.ORDERS);
  const {
    data: zones,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ZONES_QUERY_KEY,
    queryFn: deliveryZonesApi.list,
  });

  const form = useForm<ZoneFormValues>({
    resolver: zodResolver(zoneFormSchema),
    defaultValues: EMPTY_ZONE_FORM,
    mode: FORM_VALIDATION_MODE,
  });
  const [editingZone, setEditingZone] = useState<DeliveryZone | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeliveryZone | null>(null);

  const create = useApiMutation({
    mutationFn: (values: ZoneFormValues) => deliveryZonesApi.create(toZoneInput(values)),
    successMessage: "Delivery zone added.",
    onSuccess: (createdZone) => {
      form.reset(EMPTY_ZONE_FORM);
      upsertZoneInCache(queryClient, createdZone);
    },
  });

  const setDefault = useApiMutation({
    mutationFn: (id: string) => deliveryZonesApi.setDefault(id),
    invalidateKeys: [DELIVERY_ZONE_HISTORY_QUERY_KEY],
    successMessage: "Default zone changed.",
    onSuccess: (updatedZone) => applyDefaultZoneInCache(queryClient, updatedZone),
    onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
  });

  const remove = useApiMutation({
    mutationFn: (id: string) => deliveryZonesApi.remove(id),
    successMessage: "Delivery zone deleted.",
    onSuccess: (_data, zoneId) => {
      removeZoneFromCache(queryClient, zoneId);
      setDeleteTarget(null);
    },
    onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
  });

  const submitZone = form.handleSubmit((values) => create.mutate(values));

  return (
    <div>
      <h2 className="font-display text-lg font-bold text-foreground">Delivery zones</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Delivery and cash-on-delivery fees, matched by place. A place is priced by the zone that
        lists it, or by the closest place above it, such as its district. Any place no zone lists is
        priced by the default zone.
      </p>

      {canManageZones && (
        <Form {...form}>
          <form
            onSubmit={submitZone}
            noValidate
            className="mt-4 rounded-xl border border-border bg-card p-4"
          >
            <ZoneFields
              form={form}
              otherZonesLocationIds={listLocationIdsOfZones(zones ?? [], null)}
            />
            <Button type="submit" isLoading={create.isPending} className="mt-3">
              Add zone
            </Button>
          </form>
        </Form>
      )}

      {create.isError && <FormBanner className="mt-3">{getErrorMessage(create.error)}</FormBanner>}

      <div className="mt-4 space-y-2">
        {isLoading &&
          Array.from({ length: DEFAULT_SKELETON_ROW_COUNT }).map((_, index) => (
            <ZoneRowSkeleton key={index} />
          ))}

        {isError && (
          <FormBanner className="flex items-center justify-between gap-3">
            <span>Couldn&apos;t load delivery zones.</span>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Retry
            </Button>
          </FormBanner>
        )}

        {!isLoading && !isError && zones?.length === 0 && (
          <p className="text-sm text-muted-foreground">No zones yet.</p>
        )}

        {zones?.map((zone) => (
          <div key={zone.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-medium text-foreground">{zone.name}</p>
                  {zone.isDefault && <Badge tone="positive">Default</Badge>}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatRupees(zone.standardDeliveryFee)} delivery · free over{" "}
                  {formatRupees(zone.freeDeliveryThreshold)} · {formatRupees(zone.codHandlingFee)}{" "}
                  COD fee
                  {formatDeliveryDays(zone)}
                </p>
                {zone.locations.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {zone.locations.map(({ id, label }) => (
                      <span
                        key={id}
                        className="rounded-full bg-muted px-2.5 py-1 text-xs text-foreground"
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {canManageZones && (
                <div className="flex shrink-0 gap-2">
                  {!zone.isDefault && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDefault.mutate(zone.id)}
                      disabled={setDefault.isPending}
                    >
                      Set as default
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => setEditingZone(zone)}>
                    Edit
                  </Button>
                  {!zone.isDefault && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget(zone)}
                      disabled={remove.isPending}
                    >
                      Delete
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {editingZone && (
        <EditZoneModal
          key={editingZone.id}
          zone={editingZone}
          otherZonesLocationIds={listLocationIdsOfZones(zones ?? [], editingZone.id)}
          onClose={() => setEditingZone(null)}
        />
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete delivery zone"
        description={deleteTarget ? `Delete the "${deleteTarget.name}" zone?` : undefined}
        confirmLabel="Delete"
        destructive
        isPending={remove.isPending}
        onConfirm={() => {
          if (deleteTarget) remove.mutate(deleteTarget.id);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
