import { ChevronRight } from "lucide-react";

import type { LocationChild } from "../api/locationsSchemas";
import { LOCATION_BROWSE_ROOT_LABEL } from "../constants/locationMessages";

type LocationBreadcrumbProps = {
  trail: LocationChild[];
  onNavigate: (trailLength: number) => void;
};

const ROOT_TRAIL_LENGTH = 0;
const NEXT_TRAIL_STEP = 1;

export const LocationBreadcrumb = ({ trail, onNavigate }: LocationBreadcrumbProps) => (
  <nav aria-label="Where you are in the list">
    <ol className="flex flex-wrap items-center gap-1 text-sm">
      <li>
        <button
          type="button"
          onClick={() => onNavigate(ROOT_TRAIL_LENGTH)}
          className="cursor-pointer text-muted-foreground hover:text-foreground"
        >
          {LOCATION_BROWSE_ROOT_LABEL}
        </button>
      </li>
      {trail.map((place, placeIndex) => {
        const isCurrentPlace = placeIndex === trail.length - NEXT_TRAIL_STEP;
        return (
          <li key={place.id} className="flex items-center gap-1">
            <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden />
            {isCurrentPlace ? (
              <span aria-current="page" className="font-medium text-foreground">
                {place.shortName}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate(placeIndex + NEXT_TRAIL_STEP)}
                className="cursor-pointer text-muted-foreground hover:text-foreground"
              >
                {place.shortName}
              </button>
            )}
          </li>
        );
      })}
    </ol>
  </nav>
);
