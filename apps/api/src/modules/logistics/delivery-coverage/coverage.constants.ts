export const MAX_COVERAGE_RULES_PER_SAVE = 500;
export const MAX_COVERAGE_PRIORITY = 100;
export const MIN_COVERAGE_PRIORITY = 0;

export const GAP_DETAILS = {
  PRICED_BUT_UNSERVED:
    "This area has a delivery price, but no active hub has a delivery partner covering it.",
  EXCLUDED_INSIDE_PRICED_AREA:
    "This place is excluded from delivery inside an area that has a delivery price.",
  SERVED_WITHOUT_CASH:
    "Delivery works here, but no delivery partner covering it collects cash on delivery.",
  BRAND_PICKUP_UNCOVERED:
    "This brand's default pickup address isn't in any hub's pickup area, so its products can't be listed.",
  HUB_WITHOUT_DELIVERY:
    "This hub picks up from areas but no delivery partner delivers from it to anywhere.",
} as const;
