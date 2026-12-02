import type { LocationLevel } from "#generated/prisma/enums.js";

import type { HubPickupRule, PartnerCoverageRule } from "../logistics.location-coverage.types.js";

export const CoverageGapKind = {
  PRICED_BUT_UNSERVED: "PRICED_BUT_UNSERVED",
  SERVED_WITHOUT_CASH: "SERVED_WITHOUT_CASH",
  HUB_WITHOUT_DELIVERY: "HUB_WITHOUT_DELIVERY",
  BRAND_PICKUP_UNCOVERED: "BRAND_PICKUP_UNCOVERED",
} as const;

export type CoverageGapKind = (typeof CoverageGapKind)[keyof typeof CoverageGapKind];

export type CoverageGap = {
  kind: CoverageGapKind;
  locationId: string | null;
  hubId: string | null;
  brandId: string | null;
  label: string;
  detail: string;
};

export type UnlabelledCoverageGap = Omit<CoverageGap, "label">;

export type BrandPickupSite = {
  brandId: string;
  locationId: string | null;
};

export type CoverageSnapshot = {
  hubs: { id: string; name: string }[];
  brandPickupSites: BrandPickupSite[];
  hubPickupRules: HubPickupRule[];
  partnerRules: PartnerCoverageRule[];
  pricedLocationIds: string[];
  chainsByLocationId: Map<string, string[]>;
};

export type CoverageRuleInput = {
  locationId: string;
  isExcluded: boolean;
};

export type PartnerCoverageRuleInput = CoverageRuleInput & { priority: number };

export type StoredCoverageRule = CoverageRuleInput & { id: string; priority?: number };

export type CoverageRuleDiff<Rule extends CoverageRuleInput> = {
  idsToDelete: string[];
  rulesToCreate: Rule[];
  rulesToUpdate: { id: string; rule: Rule }[];
};

export type CoverageRuleView = {
  locationId: string;
  label: string;
  level: LocationLevel;
  isExcluded: boolean;
};

export type PartnerCoverageRuleView = CoverageRuleView & { hubId: string; priority: number };

export type CoverageGapsResponse = { gaps: CoverageGap[] };
