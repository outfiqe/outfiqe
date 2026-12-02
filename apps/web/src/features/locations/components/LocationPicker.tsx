"use client";

import type { AutocompleteInput } from "@outfiqe/design-system";
import { Label } from "@outfiqe/design-system";
import { forwardRef, useId } from "react";

import { describeUndeliverableProvince, LOCATION_MESSAGES } from "../constants/location.constants";
import { useLocationPicker } from "../hooks/useLocationPicker";
import type { LocationSelection } from "../schemas/locationSchemas";
import { CityAutocomplete } from "./CityAutocomplete";
import { ProvinceSelect } from "./ProvinceSelect";

type LocationPickerProps = Omit<
  React.ComponentPropsWithoutRef<typeof AutocompleteInput>,
  "value" | "onChange" | "defaultValue" | "placeholder"
> & {
  value: LocationSelection | null;
  onChange: (selection: LocationSelection | null) => void;
  limitsToDeliverablePlaces?: boolean;
};

export const LocationPicker = forwardRef<HTMLSelectElement, LocationPickerProps>(
  ({ value, onChange, id, disabled, limitsToDeliverablePlaces = true, ...cityInputProps }, ref) => {
    const picker = useLocationPicker({ value, onChange });
    const fieldIdPrefix = useId();
    const provinceSelectId = `${fieldIdPrefix}-province`;
    const cityInputId = id ?? `${fieldIdPrefix}-city`;
    const { selectedProvince } = picker;

    return (
      <div className="space-y-2">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor={provinceSelectId}>{LOCATION_MESSAGES.PROVINCE_LABEL}</Label>
            <ProvinceSelect
              ref={ref}
              id={provinceSelectId}
              disabled={disabled}
              provinces={picker.provinces}
              provinceId={picker.provinceId}
              isLoading={picker.isLoadingProvinces}
              limitsToDeliverablePlaces={limitsToDeliverablePlaces}
              onChooseProvince={picker.chooseProvince}
            />
          </div>
          <div>
            <Label htmlFor={cityInputId}>{LOCATION_MESSAGES.CITY_LABEL}</Label>
            <CityAutocomplete
              {...cityInputProps}
              id={cityInputId}
              disabled={disabled}
              cityRows={picker.cityRows}
              inputText={picker.cityInputText}
              canChooseCity={picker.canChooseCity}
              isLoading={picker.isLoadingCities}
              hasFailed={picker.hasCitiesFailed}
              limitsToDeliverablePlaces={limitsToDeliverablePlaces}
              onTypeQuery={picker.typeCityQuery}
              onResetQuery={picker.resetCityQuery}
              onChooseCity={picker.chooseCity}
            />
          </div>
        </div>

        {picker.hasProvincesFailed && (
          <p role="alert" className="text-xs text-muted-foreground">
            {LOCATION_MESSAGES.PROVINCES_ERROR}
          </p>
        )}

        {limitsToDeliverablePlaces &&
          selectedProvince !== null &&
          !picker.isSelectedProvinceDeliverable && (
            <p role="status" className="text-xs text-muted-foreground">
              {describeUndeliverableProvince(selectedProvince.shortName)}
            </p>
          )}
      </div>
    );
  },
);
LocationPicker.displayName = "LocationPicker";
