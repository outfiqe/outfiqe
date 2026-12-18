const MS_PER_MINUTE = 60 * 1000;
const STALE_TIME_MINUTES = 60;

export const LOCATION_TREE_STALE_TIME_MS = STALE_TIME_MINUTES * MS_PER_MINUTE;
export const LOCATION_CITY_SKELETON_ROW_COUNT = 5;
export const ROOT_LOCATION_PARENT_KEY = "root";
export const NO_PROVINCE_OPTION_VALUE = "";

export const LOCATION_QUERY_KEY = "locations";

export const LOCATION_MESSAGES = {
  PROVINCE_LABEL: "Province",
  PROVINCE_PLACEHOLDER: "Select province",
  PROVINCE_LOADING: "Loading provinces",
  PROVINCE_NOT_DELIVERABLE_SUFFIX: "(we don't deliver here yet)",
  PROVINCES_ERROR: "We couldn't load provinces right now. Please try again",
  CITY_LABEL: "City",
  CITY_PLACEHOLDER: "Search your city",
  CITY_PLACEHOLDER_WITHOUT_PROVINCE: "Select a province first",
  CITY_NOT_DELIVERABLE: "We don't deliver here yet",
  CITIES_ERROR: "We couldn't load cities right now. Please try again",
  CITIES_EMPTY: "No matching city. Try another spelling.",
} as const;

export const describeUndeliverableProvince = (provinceName: string): string =>
  `We don't deliver anywhere in ${provinceName} yet.`;
