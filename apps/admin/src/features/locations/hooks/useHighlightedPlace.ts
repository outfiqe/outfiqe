import { useEffect, useState } from "react";

import { LOCATION_HIGHLIGHT_DURATION_MS } from "../constants/location.constants";

export const useHighlightedPlace = () => {
  const [highlightedPlaceId, setHighlightedPlaceId] = useState<string | null>(null);

  useEffect(() => {
    if (highlightedPlaceId === null) return;
    const timeout = setTimeout(() => setHighlightedPlaceId(null), LOCATION_HIGHLIGHT_DURATION_MS);
    return () => clearTimeout(timeout);
  }, [highlightedPlaceId]);

  return { highlightedPlaceId, highlightPlace: setHighlightedPlaceId };
};
