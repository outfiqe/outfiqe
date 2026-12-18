import { X } from "lucide-react";
import type { ReactNode } from "react";

import type { SelectedLocation } from "../api/locationsSchemas";

type SelectedLocationChipsProps = {
  selectedLocations: SelectedLocation[];
  onRemove: (locationId: string) => void;
  renderSelectionExtra?: (location: SelectedLocation) => ReactNode;
};

const NO_SELECTIONS = 0;

export const SelectedLocationChips = ({
  selectedLocations,
  onRemove,
  renderSelectionExtra,
}: SelectedLocationChipsProps) => {
  if (selectedLocations.length === NO_SELECTIONS) {
    return <p className="text-xs text-muted-foreground">No places chosen yet.</p>;
  }

  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Chosen places">
      {selectedLocations.map((location) => (
        <li
          key={location.id}
          className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs font-medium text-foreground"
        >
          <span>{location.label}</span>
          {renderSelectionExtra?.(location)}
          <button
            type="button"
            onClick={() => onRemove(location.id)}
            aria-label={`Remove ${location.label}`}
            className="cursor-pointer text-muted-foreground hover:text-foreground"
          >
            <X className="size-3" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
};
