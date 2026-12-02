import { Checkbox } from "@outfiqe/design-system";

import type { SelectedLocation } from "../api/locationsSchemas";
import { LOCATION_SEARCH_MIN_QUERY_LENGTH } from "../constants/location.constants";
import {
  LOCATION_SEARCH_EMPTY,
  LOCATION_SEARCH_ERROR,
  LOCATION_SEARCH_HINT,
} from "../constants/locationMessages";
import { useLocationSearch } from "../hooks/useLocationSearch";
import { isLocationSelected } from "../utils/locationTree.utils";

type LocationSearchResultsProps = {
  query: string;
  selectedLocations: SelectedLocation[];
  disabledLocationIds: string[];
  onToggle: (location: SelectedLocation) => void;
};

const NO_MATCHES = 0;

export const LocationSearchResults = ({
  query,
  selectedLocations,
  disabledLocationIds,
  onToggle,
}: LocationSearchResultsProps) => {
  const isQueryLongEnough = query.length >= LOCATION_SEARCH_MIN_QUERY_LENGTH;
  const { data: matches, isLoading, isError } = useLocationSearch(query, isQueryLongEnough);

  if (!isQueryLongEnough) {
    return <p className="text-xs text-muted-foreground">{LOCATION_SEARCH_HINT}</p>;
  }
  if (isLoading) return <p className="text-xs text-muted-foreground">Searching…</p>;
  if (isError) {
    return (
      <p role="alert" className="text-xs text-muted-foreground">
        {LOCATION_SEARCH_ERROR}
      </p>
    );
  }
  if (matches?.length === NO_MATCHES) {
    return <p className="text-xs text-muted-foreground">{LOCATION_SEARCH_EMPTY}</p>;
  }

  return (
    <ul aria-label="Matching places" className="space-y-1">
      {matches?.map(({ id, label }) => {
        const isSelected = isLocationSelected(selectedLocations, id);
        return (
          <li key={id}>
            <label className="flex cursor-pointer items-center gap-2 py-0.5 text-sm text-foreground">
              <Checkbox
                checked={isSelected}
                disabled={disabledLocationIds.includes(id) && !isSelected}
                onChange={() => onToggle({ id, label })}
              />
              <span>{label}</span>
            </label>
          </li>
        );
      })}
    </ul>
  );
};
