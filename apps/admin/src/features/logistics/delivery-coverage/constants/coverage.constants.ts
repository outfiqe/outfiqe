import type { CoverageGapKind } from "../api/coverageSchemas";

export const COVERAGE_COUNTRY_CODE = "NP";
export const COVERAGE_GAPS_QUERY_KEY = ["logistics-coverage-gaps"] as const;

export const FIRST_COVERAGE_PRIORITY = 0;
export const MAX_COVERAGE_PRIORITY = 100;

export const COVERAGE_GAPS_LOADING_ROW_COUNT = 3;
export const NO_COVERAGE_GAPS = 0;

export const COVERAGE_GAPS_EMPTY_MESSAGE = "No coverage gaps";
export const COVERAGE_GAPS_EMPTY_HINT =
  "Every priced place has a courier, cash can be collected where delivery works, and every brand pickup is covered.";
export const COVERAGE_GAPS_ERROR_MESSAGE = "We couldn't load the coverage gaps.";

export type CoverageGapFixLink = {
  label: string;
  to: "/delivery-zones" | "/logistics/hubs" | "/logistics/partners";
};

type CoverageGapKindCopy = {
  title: string;
  explanation: string;
  fixLinks: CoverageGapFixLink[];
};

const COURIER_COVERAGE_LINK: CoverageGapFixLink = {
  label: "Add courier coverage",
  to: "/logistics/partners",
};
const OPEN_HUBS_LINK: CoverageGapFixLink = { label: "Open hubs", to: "/logistics/hubs" };
const HUB_PICKUP_LINK: CoverageGapFixLink = {
  label: "Edit hub pickup areas",
  to: "/logistics/hubs",
};
const ZONE_PRICING_LINK: CoverageGapFixLink = {
  label: "Review delivery zones",
  to: "/delivery-zones",
};

export const COVERAGE_GAP_KIND_COPY: Record<CoverageGapKind, CoverageGapKindCopy> = {
  PRICED_BUT_UNSERVED: {
    title: "Priced but no courier delivers there",
    explanation:
      "Shoppers see a delivery price for these places, but no active hub has a courier covering them, so orders there can't be delivered.",
    fixLinks: [COURIER_COVERAGE_LINK, ZONE_PRICING_LINK],
  },
  SERVED_WITHOUT_CASH: {
    title: "Delivery works but cash can't be collected",
    explanation:
      "A courier delivers to these places, but none of the couriers covering them collects cash on delivery, so shoppers can't pay on arrival.",
    fixLinks: [COURIER_COVERAGE_LINK],
  },
  HUB_WITHOUT_DELIVERY: {
    title: "Hub with no courier delivering from it",
    explanation:
      "Riders from these hubs collect parcels, but no courier delivers from them to anywhere, so the parcels get stuck at the hub.",
    fixLinks: [COURIER_COVERAGE_LINK, OPEN_HUBS_LINK],
  },
  BRAND_PICKUP_UNCOVERED: {
    title: "Brand pickup not covered by any hub",
    explanation:
      "These brands' default pickup addresses aren't in any hub's pickup area, so their products can't be listed until a hub covers them.",
    fixLinks: [HUB_PICKUP_LINK],
  },
};
