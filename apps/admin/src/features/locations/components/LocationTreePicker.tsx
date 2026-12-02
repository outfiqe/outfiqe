import { SearchInput } from "@outfiqe/design-system";
import { useDebouncedValue } from "@outfiqe/hooks";
import { type KeyboardEvent, type ReactNode, useState } from "react";

import type { SelectedLocation } from "../api/locationsSchemas";
import { LOCATION_SEARCH_DEBOUNCE_MS } from "../constants/location.constants";
import {
  addLocationSelection,
  isLocationSelected,
  removeLocationSelection,
} from "../utils/locationTree.utils";
import { LocationSearchResults } from "./LocationSearchResults";
import { LocationTreeBranch } from "./LocationTreeNode";
import { SelectedLocationChips } from "./SelectedLocationChips";

export type LocationTreePickerProps = {
  selectedLocations: SelectedLocation[];
  onChange: (selectedLocations: SelectedLocation[]) => void;
  disabledLocationIds?: string[];
  renderSelectionExtra?: (location: SelectedLocation) => ReactNode;
};

const ENTER_KEY = "Enter";

const ignoreEnterKey = (event: KeyboardEvent<HTMLDivElement>) => {
  if (event.key === ENTER_KEY) event.preventDefault();
};

const NO_DISABLED_LOCATION_IDS: string[] = [];
const NO_ANCESTORS: [] = [];

export const LocationTreePicker = ({
  selectedLocations,
  onChange,
  disabledLocationIds = NO_DISABLED_LOCATION_IDS,
  renderSelectionExtra,
}: LocationTreePickerProps) => {
  const [searchText, setSearchText] = useState("");
  const searchQuery = useDebouncedValue(searchText.trim(), LOCATION_SEARCH_DEBOUNCE_MS);
  const isSearching = searchText.trim() !== "";

  const toggleLocation = (location: SelectedLocation) =>
    onChange(
      isLocationSelected(selectedLocations, location.id)
        ? removeLocationSelection(selectedLocations, location.id)
        : addLocationSelection(selectedLocations, location),
    );

  return (
    <div className="space-y-3">
      <SelectedLocationChips
        selectedLocations={selectedLocations}
        onRemove={(locationId) => onChange(removeLocationSelection(selectedLocations, locationId))}
        renderSelectionExtra={renderSelectionExtra}
      />
      <div onKeyDown={ignoreEnterKey} className="max-w-sm">
        <SearchInput
          value={searchText}
          onValueChange={setSearchText}
          placeholder="Search a municipality or area"
          ariaLabel="Search places"
        />
      </div>
      <div className="max-h-72 overflow-y-auto rounded-lg border border-border p-2">
        {isSearching ? (
          <LocationSearchResults
            query={searchQuery}
            selectedLocations={selectedLocations}
            disabledLocationIds={disabledLocationIds}
            onToggle={toggleLocation}
          />
        ) : (
          <LocationTreeBranch
            parentId={null}
            ancestors={NO_ANCESTORS}
            selectedLocations={selectedLocations}
            disabledLocationIds={disabledLocationIds}
            onToggle={toggleLocation}
          />
        )}
      </div>
    </div>
  );
};
