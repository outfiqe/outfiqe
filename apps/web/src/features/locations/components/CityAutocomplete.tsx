"use client";

import {
  Autocomplete,
  AutocompleteContent,
  AutocompleteInput,
  AutocompleteItem,
  Skeleton,
} from "@outfiqe/design-system";

import {
  LOCATION_CITY_SKELETON_ROW_COUNT,
  LOCATION_MESSAGES,
} from "../constants/location.constants";
import type { LocationCity } from "../schemas/locationSchemas";
import type { CityRow } from "../utils/locationPicker.utils";

const NO_CITY_ROWS = 0;

type CityAutocompleteProps = Omit<
  React.ComponentPropsWithoutRef<typeof AutocompleteInput>,
  "value" | "onChange" | "defaultValue" | "placeholder"
> & {
  cityRows: CityRow[];
  inputText: string;
  canChooseCity: boolean;
  isLoading: boolean;
  hasFailed: boolean;
  limitsToDeliverablePlaces: boolean;
  onTypeQuery: (query: string) => void;
  onResetQuery: () => void;
  onChooseCity: (city: LocationCity) => void;
};

export const CityAutocomplete = ({
  cityRows,
  inputText,
  canChooseCity,
  isLoading,
  hasFailed,
  limitsToDeliverablePlaces,
  onTypeQuery,
  onResetQuery,
  onChooseCity,
  disabled,
  onBlur,
  ...inputProps
}: CityAutocompleteProps) => {
  const hasNoMatchingCity = !isLoading && !hasFailed && cityRows.length === NO_CITY_ROWS;

  return (
    <Autocomplete>
      <AutocompleteInput
        {...inputProps}
        disabled={disabled || !canChooseCity}
        placeholder={
          canChooseCity
            ? LOCATION_MESSAGES.CITY_PLACEHOLDER
            : LOCATION_MESSAGES.CITY_PLACEHOLDER_WITHOUT_PROVINCE
        }
        value={inputText}
        onChange={({ target }) => onTypeQuery(target.value)}
        onBlur={(event) => {
          onResetQuery();
          onBlur?.(event);
        }}
      />

      <AutocompleteContent className="mt-2">
        {isLoading &&
          Array.from({ length: LOCATION_CITY_SKELETON_ROW_COUNT }, (_, index) => (
            <Skeleton key={index} className="mx-1.5 my-1 h-7 rounded-md" />
          ))}

        {cityRows.map((city) => {
          const isOffLimits = limitsToDeliverablePlaces && !city.isDeliverable;
          return (
            <AutocompleteItem
              key={city.id}
              value={city.id}
              disabled={isOffLimits}
              onSelect={() => onChooseCity(city)}
            >
              <span className="truncate text-[13px] text-foreground">{city.shortName}</span>{" "}
              {city.shouldShowDistrict && (
                <span className="truncate text-xs text-muted-foreground">{city.districtName}</span>
              )}
              {isOffLimits && (
                <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                  {LOCATION_MESSAGES.CITY_NOT_DELIVERABLE}
                </span>
              )}
            </AutocompleteItem>
          );
        })}

        {hasFailed && (
          <p role="alert" className="px-2 py-4 text-center text-xs text-muted-foreground">
            {LOCATION_MESSAGES.CITIES_ERROR}
          </p>
        )}

        {hasNoMatchingCity && (
          <p role="status" className="px-2 py-4 text-center text-xs text-muted-foreground">
            {LOCATION_MESSAGES.CITIES_EMPTY}
          </p>
        )}
      </AutocompleteContent>
    </Autocomplete>
  );
};
