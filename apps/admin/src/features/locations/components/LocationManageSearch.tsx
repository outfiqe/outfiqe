import { Button, SearchInput } from "@outfiqe/design-system";
import { useDebouncedValue } from "@outfiqe/hooks";
import { type KeyboardEvent, useState } from "react";

import type { LocationView } from "../api/locationsSchemas";
import {
  LOCATION_LEVEL_LABELS,
  LOCATION_SEARCH_DEBOUNCE_MS,
  LOCATION_SEARCH_MIN_QUERY_LENGTH,
} from "../constants/location.constants";
import {
  LOCATION_MANAGE_SEARCH_EMPTY,
  LOCATION_MANAGE_SEARCH_ERROR,
  LOCATION_MANAGE_SEARCH_HINT,
  LOCATION_MANAGE_SEARCH_LABEL,
  LOCATION_MANAGE_SEARCH_LOADING,
  LOCATION_MANAGE_SEARCH_RESULTS_LABEL,
  LOCATION_MANAGE_SEARCH_RETRY,
} from "../constants/locationMessages";
import { useManagedLocationSearch } from "../hooks/useManagedLocationSearch";
import { describeWhereLocationSits } from "../utils/locationSearch.utils";

type LocationManageSearchProps = {
  provinceId: string | null;
  isRevealing: boolean;
  onChoose: (place: LocationView) => void;
};

const NO_MATCHES = 0;
const ESCAPE_KEY = "Escape";
const EMPTY_SEARCH_TEXT = "";

export const LocationManageSearch = ({
  provinceId,
  isRevealing,
  onChoose,
}: LocationManageSearchProps) => {
  const [searchText, setSearchText] = useState(EMPTY_SEARCH_TEXT);
  const typedQuery = searchText.trim();
  const debouncedQuery = useDebouncedValue(typedQuery, LOCATION_SEARCH_DEBOUNCE_MS);
  const isQueryLongEnough = typedQuery.length >= LOCATION_SEARCH_MIN_QUERY_LENGTH;
  const {
    data: matches,
    isFetching,
    isError,
    refetch,
  } = useManagedLocationSearch(
    debouncedQuery,
    provinceId,
    debouncedQuery.length >= LOCATION_SEARCH_MIN_QUERY_LENGTH,
  );

  const isSearching = isQueryLongEnough && (debouncedQuery !== typedQuery || isFetching);

  const clearSearch = () => setSearchText(EMPTY_SEARCH_TEXT);

  const chooseMatch = (place: LocationView) => {
    clearSearch();
    onChoose(place);
  };

  const clearOnEscape = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === ESCAPE_KEY && searchText !== EMPTY_SEARCH_TEXT) {
      event.stopPropagation();
      clearSearch();
    }
  };

  const renderResults = () => {
    if (!isQueryLongEnough) {
      return <p className="text-xs text-muted-foreground">{LOCATION_MANAGE_SEARCH_HINT}</p>;
    }
    if (isSearching) {
      return <p className="text-xs text-muted-foreground">{LOCATION_MANAGE_SEARCH_LOADING}</p>;
    }
    if (isError) {
      return (
        <div role="alert" className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>{LOCATION_MANAGE_SEARCH_ERROR}</span>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            {LOCATION_MANAGE_SEARCH_RETRY}
          </Button>
        </div>
      );
    }
    if (matches?.length === NO_MATCHES) {
      return (
        <p className="text-xs text-muted-foreground">
          {LOCATION_MANAGE_SEARCH_EMPTY} &ldquo;{typedQuery}&rdquo;.
        </p>
      );
    }
    return (
      <ul aria-label={LOCATION_MANAGE_SEARCH_RESULTS_LABEL} className="space-y-1">
        {matches?.map((place) => (
          <li key={place.id}>
            <Button
              variant="ghost"
              size="sm"
              disabled={isRevealing}
              className="h-auto w-full justify-between gap-3 py-2 text-left"
              onClick={() => chooseMatch(place)}
            >
              <span className="font-medium text-foreground">{place.label}</span>
              <span className="text-xs text-muted-foreground">
                {LOCATION_LEVEL_LABELS[place.level]} in {describeWhereLocationSits(place)}
              </span>
            </Button>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <div onKeyDown={clearOnEscape} className="max-w-xl space-y-2">
      <SearchInput
        value={searchText}
        onValueChange={setSearchText}
        placeholder={LOCATION_MANAGE_SEARCH_LABEL}
        ariaLabel={LOCATION_MANAGE_SEARCH_LABEL}
      />
      {searchText !== EMPTY_SEARCH_TEXT && (
        <div
          aria-live="polite"
          className="max-h-72 overflow-y-auto rounded-lg border border-border p-2"
        >
          {renderResults()}
        </div>
      )}
    </div>
  );
};
