"use client";

import {
  Autocomplete,
  AutocompleteContent,
  AutocompleteInput,
  AutocompleteItem,
  Button,
  Skeleton,
} from "@outfiqe/design-system";
import { useDebouncedValue } from "@outfiqe/hooks";
import { forwardRef, useState } from "react";

import {
  LOCATION_MESSAGES,
  LOCATION_SEARCH_DEBOUNCE_MS,
  LOCATION_SEARCH_MIN_QUERY_LENGTH,
  LOCATION_SEARCH_SKELETON_ROW_COUNT,
} from "../constants/location.constants";
import { useLocationSearch } from "../hooks/useLocationSearch";
import type { LocationSelection } from "../schemas/locationSchemas";
import { LocationBrowserModal } from "./LocationBrowserModal";

const NO_MATCHES = 0;

type LocationPickerProps = Omit<
  React.ComponentPropsWithoutRef<typeof AutocompleteInput>,
  "value" | "onChange" | "defaultValue" | "placeholder"
> & {
  value: LocationSelection | null;
  onChange: (selection: LocationSelection) => void;
};

export const LocationPicker = forwardRef<HTMLInputElement, LocationPickerProps>(
  ({ value, onChange, onBlur, disabled, ...inputProps }, ref) => {
    const selectedLabel = value?.label ?? "";
    const [query, setQuery] = useState(selectedLabel);
    const [isBrowsing, setIsBrowsing] = useState(false);

    const [syncedLabel, setSyncedLabel] = useState(selectedLabel);
    if (selectedLabel !== syncedLabel) {
      setSyncedLabel(selectedLabel);
      setQuery(selectedLabel);
    }

    const debouncedQuery = useDebouncedValue(query, LOCATION_SEARCH_DEBOUNCE_MS);
    const trimmedQuery = query.trim();
    const trimmedDebouncedQuery = debouncedQuery.trim();
    const isQueryTooShort = trimmedQuery.length < LOCATION_SEARCH_MIN_QUERY_LENGTH;
    const canSearch = trimmedDebouncedQuery.length >= LOCATION_SEARCH_MIN_QUERY_LENGTH;

    const {
      data: searchResults,
      isLoading: isFetchingLocations,
      isError: hasSearchFailed,
    } = useLocationSearch(trimmedDebouncedQuery, canSearch);
    const matchingLocations = searchResults ?? [];

    const isWaitingForResults =
      !isQueryTooShort && (isFetchingLocations || trimmedQuery !== trimmedDebouncedQuery);
    const hasNoMatchingLocation =
      !isQueryTooShort &&
      !isWaitingForResults &&
      !hasSearchFailed &&
      matchingLocations.length === NO_MATCHES;

    const selectLocation = (selection: LocationSelection) => {
      setQuery(selection.label);
      onChange(selection);
    };

    const selectFromBrowser = (selection: LocationSelection) => {
      setIsBrowsing(false);
      selectLocation(selection);
    };

    return (
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Autocomplete>
            <AutocompleteInput
              {...inputProps}
              ref={ref}
              disabled={disabled}
              placeholder={LOCATION_MESSAGES.SEARCH_PLACEHOLDER}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onBlur={(event) => {
                setQuery(selectedLabel);
                onBlur?.(event);
              }}
            />

            <AutocompleteContent className="mt-2">
              {isQueryTooShort && (
                <p role="status" className="px-2 py-4 text-center text-xs text-muted-foreground">
                  {LOCATION_MESSAGES.SEARCH_HINT}
                </p>
              )}

              {isWaitingForResults &&
                Array.from({ length: LOCATION_SEARCH_SKELETON_ROW_COUNT }, (_, index) => (
                  <Skeleton key={index} className="mx-1.5 my-1 h-7 rounded-md" />
                ))}

              {!isQueryTooShort &&
                !isWaitingForResults &&
                matchingLocations.map(({ id, label }) => (
                  <AutocompleteItem
                    key={id}
                    value={id}
                    onSelect={() => selectLocation({ locationId: id, label })}
                  >
                    <span className="truncate text-[13px] text-foreground">{label}</span>
                  </AutocompleteItem>
                ))}

              {hasSearchFailed && !isWaitingForResults && (
                <p role="alert" className="px-2 py-4 text-center text-xs text-muted-foreground">
                  {LOCATION_MESSAGES.SEARCH_ERROR}
                </p>
              )}

              {hasNoMatchingLocation && (
                <p role="status" className="px-2 py-4 text-center text-xs text-muted-foreground">
                  {LOCATION_MESSAGES.SEARCH_EMPTY}
                </p>
              )}
            </AutocompleteContent>
          </Autocomplete>
        </div>

        <Button
          type="button"
          variant="outline"
          className="shrink-0"
          aria-label={LOCATION_MESSAGES.BROWSE_BUTTON}
          disabled={disabled}
          onClick={() => setIsBrowsing(true)}
        >
          {LOCATION_MESSAGES.BROWSE_BUTTON_SHORT}
        </Button>

        {isBrowsing && (
          <LocationBrowserModal onClose={() => setIsBrowsing(false)} onSelect={selectFromBrowser} />
        )}
      </div>
    );
  },
);
LocationPicker.displayName = "LocationPicker";
