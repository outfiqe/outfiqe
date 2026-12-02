export const LOCATION_SEARCH_DEBOUNCE_MS = 300;
export const LOCATION_SEARCH_MIN_QUERY_LENGTH = 2;
export const LOCATION_SEARCH_LIMIT = 10;
export const LOCATION_SEARCH_SKELETON_ROW_COUNT = 4;
export const LOCATION_BROWSE_SKELETON_ROW_COUNT = 6;
export const LOCATION_TREE_STALE_TIME_MS = 10 * 60 * 1000;
export const ROOT_LOCATION_PARENT_KEY = "root";

export const LOCATION_QUERY_KEY = "locations";

export const LOCATION_MESSAGES = {
  SEARCH_PLACEHOLDER: "Search your area or municipality",
  SEARCH_HINT: "Type at least 2 letters, or browse by province.",
  SEARCH_ERROR: "We couldn't load places right now. Please try again",
  SEARCH_EMPTY: "No matching place. Try another spelling or browse by province.",
  BROWSE_BUTTON: "Browse by province",
  BROWSE_BUTTON_SHORT: "Browse",
  BROWSE_TITLE: "Choose a place",
  BROWSE_ERROR: "We couldn't load this list. Please try again",
  BROWSE_EMPTY: "Nothing is listed here yet.",
  BROWSE_RETRY: "Try again",
  BROWSE_BACK: "Back",
  BROWSE_ROOT: "All provinces",
  BROWSE_TRAIL_LABEL: "Where you are in the list",
  BROWSE_AREAS: "Areas",
  BROWSE_SELECT_ERROR: "We couldn't select that place. Please try again",
} as const;
