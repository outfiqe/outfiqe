import { Button, Checkbox, Skeleton } from "@outfiqe/design-system";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";

import type { LocationChild, SelectedLocation } from "../api/locationsSchemas";
import { LOCATION_LEVEL_LABELS } from "../constants/location.constants";
import { LOCATION_BROWSE_EMPTY, LOCATION_BROWSE_ERROR } from "../constants/locationMessages";
import { useLocationChildren } from "../hooks/useLocationChildren";
import { buildLocationLabel, isLocationSelected } from "../utils/locationTree.utils";

type TreeAncestor = Pick<LocationChild, "level" | "shortName">;

type LocationTreeBranchProps = {
  parentId: string | null;
  ancestors: TreeAncestor[];
  selectedLocations: SelectedLocation[];
  disabledLocationIds: string[];
  onToggle: (location: SelectedLocation) => void;
};

type LocationTreeNodeProps = Omit<LocationTreeBranchProps, "parentId"> & {
  place: LocationChild;
};

const INDENT_CLASS = "ml-5 border-l border-border pl-3";
const BRANCH_SKELETON_ROW_COUNT = 2;
const NO_PLACES = 0;

const LocationTreeNode = ({
  place,
  ancestors,
  selectedLocations,
  disabledLocationIds,
  onToggle,
}: LocationTreeNodeProps) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const label = buildLocationLabel(place, ancestors);
  const isSelected = isLocationSelected(selectedLocations, place.id);
  const isDisabled = disabledLocationIds.includes(place.id) && !isSelected;
  const ExpandIcon = isExpanded ? ChevronDown : ChevronRight;

  return (
    <li>
      <div className="flex items-center gap-1.5 py-1">
        {place.hasChildren ? (
          <button
            type="button"
            aria-expanded={isExpanded}
            aria-label={`${isExpanded ? "Collapse" : "Expand"} ${place.shortName}`}
            onClick={() => setIsExpanded((wasExpanded) => !wasExpanded)}
            className="flex size-5 shrink-0 cursor-pointer items-center justify-center text-muted-foreground hover:text-foreground"
          >
            <ExpandIcon className="size-4" aria-hidden />
          </button>
        ) : (
          <span className="size-5 shrink-0" aria-hidden />
        )}
        <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
          <Checkbox
            checked={isSelected}
            disabled={isDisabled}
            onChange={() => onToggle({ id: place.id, label })}
          />
          <span>{place.shortName}</span>
          <span className="text-xs text-muted-foreground">
            {LOCATION_LEVEL_LABELS[place.level]}
          </span>
        </label>
      </div>
      {isExpanded && (
        <LocationTreeBranch
          parentId={place.id}
          ancestors={[...ancestors, place]}
          selectedLocations={selectedLocations}
          disabledLocationIds={disabledLocationIds}
          onToggle={onToggle}
        />
      )}
    </li>
  );
};

export const LocationTreeBranch = ({
  parentId,
  ancestors,
  selectedLocations,
  disabledLocationIds,
  onToggle,
}: LocationTreeBranchProps) => {
  const { data: places, isLoading, isError, refetch } = useLocationChildren(parentId);
  const isRoot = parentId === null;

  return (
    <div className={isRoot ? undefined : INDENT_CLASS}>
      {isLoading && (
        <div className="space-y-1.5 py-1" aria-hidden>
          {Array.from({ length: BRANCH_SKELETON_ROW_COUNT }, (_unused, rowIndex) => (
            <Skeleton key={rowIndex} className="h-5 w-40" />
          ))}
        </div>
      )}
      {isError && (
        <p role="alert" className="flex items-center gap-2 py-1 text-xs text-muted-foreground">
          {LOCATION_BROWSE_ERROR}
          <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
            Retry
          </Button>
        </p>
      )}
      {places?.length === NO_PLACES && (
        <p className="py-1 text-xs text-muted-foreground">{LOCATION_BROWSE_EMPTY}</p>
      )}
      {places && places.length > NO_PLACES && (
        <ul>
          {places.map((place) => (
            <LocationTreeNode
              key={place.id}
              place={place}
              ancestors={ancestors}
              selectedLocations={selectedLocations}
              disabledLocationIds={disabledLocationIds}
              onToggle={onToggle}
            />
          ))}
        </ul>
      )}
    </div>
  );
};
