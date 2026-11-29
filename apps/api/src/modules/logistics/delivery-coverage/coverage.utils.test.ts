import { describe, expect, it } from "vitest";

import type { PartnerCoverageRule } from "../logistics.location-coverage.types.js";
import { CoverageGapKind, type CoverageSnapshot } from "./coverage.types.js";
import {
  computeCoverageGaps,
  diffCoverageRules,
  findExclusionsWithoutCoverage,
  findIntroducedGaps,
  withProposedHubPickupRules,
  withProposedPartnerRules,
} from "./coverage.utils.js";

const PROVINCE = "province";
const DISTRICT = "district";
const MUNICIPALITY = "municipality";
const HUB_ID = "hub-a";
const BRAND_ID = "brand-a";
const OTHER_BRAND_ID = "brand-b";
const HUB_CREATED_AT = new Date("2026-01-01T00:00:00Z");

const CHAINS = new Map([
  [PROVINCE, [PROVINCE]],
  [DISTRICT, [DISTRICT, PROVINCE]],
  [MUNICIPALITY, [MUNICIPALITY, DISTRICT, PROVINCE]],
]);

const buildPartner = (supportsCod: boolean) => ({
  id: "partner-a",
  name: "Courier",
  adapterKey: "MANUAL",
  isActive: true,
  supportsCod,
  activeAccounts: [{ id: "account-a", hubId: HUB_ID }],
});

const partnerRule = (
  locationId: string,
  { isExcluded = false, supportsCod = true } = {},
): PartnerCoverageRule => ({
  partner: buildPartner(supportsCod),
  hubId: HUB_ID,
  locationId,
  isExcluded,
  priority: 0,
  createdAt: HUB_CREATED_AT,
});

const buildSnapshot = (overrides: Partial<CoverageSnapshot> = {}): CoverageSnapshot => ({
  hubs: [{ id: HUB_ID, name: "Valley Hub" }],
  brandPickupSites: [],
  hubPickupRules: [],
  partnerRules: [],
  pricedLocationIds: [],
  chainsByLocationId: CHAINS,
  ...overrides,
});

describe("computeCoverageGaps", () => {
  it("reports a priced area no partner delivers to", () => {
    const gaps = computeCoverageGaps(buildSnapshot({ pricedLocationIds: [DISTRICT] }));

    expect(gaps).toEqual([
      expect.objectContaining({ kind: CoverageGapKind.PRICED_BUT_UNSERVED, locationId: DISTRICT }),
    ]);
  });

  it("reports an excluded place inside a served priced area", () => {
    const gaps = computeCoverageGaps(
      buildSnapshot({
        pricedLocationIds: [DISTRICT],
        partnerRules: [partnerRule(DISTRICT), partnerRule(MUNICIPALITY, { isExcluded: true })],
      }),
    );

    expect(gaps).toEqual([
      expect.objectContaining({
        kind: CoverageGapKind.PRICED_BUT_UNSERVED,
        locationId: MUNICIPALITY,
      }),
    ]);
  });

  it("reports served places where nobody collects cash", () => {
    const gaps = computeCoverageGaps(
      buildSnapshot({
        pricedLocationIds: [DISTRICT],
        partnerRules: [partnerRule(DISTRICT, { supportsCod: false })],
      }),
    );

    expect(gaps).toEqual([
      expect.objectContaining({ kind: CoverageGapKind.SERVED_WITHOUT_CASH, locationId: DISTRICT }),
    ]);
  });

  it("reports a hub with pickup places but no delivery rule", () => {
    const gaps = computeCoverageGaps(
      buildSnapshot({
        hubPickupRules: [
          { hubId: HUB_ID, hubCreatedAt: HUB_CREATED_AT, locationId: DISTRICT, isExcluded: false },
        ],
      }),
    );

    expect(gaps).toEqual([
      expect.objectContaining({ kind: CoverageGapKind.HUB_WITHOUT_DELIVERY, hubId: HUB_ID }),
    ]);
  });

  it("reports a brand whose default pickup place no hub collects from", () => {
    const gaps = computeCoverageGaps(
      buildSnapshot({ brandPickupSites: [{ brandId: BRAND_ID, locationId: MUNICIPALITY }] }),
    );

    expect(gaps).toEqual([
      expect.objectContaining({
        kind: CoverageGapKind.BRAND_PICKUP_UNCOVERED,
        brandId: BRAND_ID,
        locationId: MUNICIPALITY,
      }),
    ]);
  });

  it("reports a brand whose default pickup address isn't tied to a place", () => {
    const gaps = computeCoverageGaps(
      buildSnapshot({ brandPickupSites: [{ brandId: BRAND_ID, locationId: null }] }),
    );

    expect(gaps).toEqual([
      expect.objectContaining({
        kind: CoverageGapKind.BRAND_PICKUP_UNCOVERED,
        brandId: BRAND_ID,
        locationId: null,
      }),
    ]);
  });

  it("keeps two brands at the same uncovered place as separate gaps", () => {
    const gaps = computeCoverageGaps(
      buildSnapshot({
        brandPickupSites: [
          { brandId: BRAND_ID, locationId: MUNICIPALITY },
          { brandId: OTHER_BRAND_ID, locationId: MUNICIPALITY },
        ],
      }),
    );

    expect(gaps.map(({ brandId }) => brandId)).toEqual([BRAND_ID, OTHER_BRAND_ID]);
  });

  it("accepts a brand whose pickup place sits under a district a hub collects from", () => {
    const gaps = computeCoverageGaps(
      buildSnapshot({
        brandPickupSites: [{ brandId: BRAND_ID, locationId: MUNICIPALITY }],
        hubPickupRules: [
          { hubId: HUB_ID, hubCreatedAt: HUB_CREATED_AT, locationId: DISTRICT, isExcluded: false },
        ],
        partnerRules: [partnerRule(PROVINCE)],
      }),
    );

    expect(gaps).toEqual([]);
  });

  it("reports a brand whose pickup place is excluded from every hub's pickup area", () => {
    const gaps = computeCoverageGaps(
      buildSnapshot({
        brandPickupSites: [{ brandId: BRAND_ID, locationId: MUNICIPALITY }],
        hubPickupRules: [
          { hubId: HUB_ID, hubCreatedAt: HUB_CREATED_AT, locationId: DISTRICT, isExcluded: false },
          {
            hubId: HUB_ID,
            hubCreatedAt: HUB_CREATED_AT,
            locationId: MUNICIPALITY,
            isExcluded: true,
          },
        ],
        partnerRules: [partnerRule(PROVINCE)],
      }),
    );

    expect(gaps).toEqual([
      expect.objectContaining({ kind: CoverageGapKind.BRAND_PICKUP_UNCOVERED, brandId: BRAND_ID }),
    ]);
  });

  it("reports nothing when everything priced is served with cash", () => {
    const gaps = computeCoverageGaps(
      buildSnapshot({ pricedLocationIds: [DISTRICT], partnerRules: [partnerRule(PROVINCE)] }),
    );

    expect(gaps).toEqual([]);
  });
});

describe("findIntroducedGaps", () => {
  it("returns only the gaps a proposed partner change adds", () => {
    const before = buildSnapshot({
      pricedLocationIds: [DISTRICT],
      partnerRules: [partnerRule(DISTRICT)],
    });
    const after = withProposedPartnerRules(before, {
      partner: buildPartner(true),
      hubId: HUB_ID,
      rules: [],
    });

    expect(findIntroducedGaps(before, after)).toEqual([
      expect.objectContaining({ kind: CoverageGapKind.PRICED_BUT_UNSERVED, locationId: DISTRICT }),
    ]);
    expect(findIntroducedGaps(after, before)).toEqual([]);
  });

  it("flags a hub that has pickup places but loses its delivery rules", () => {
    const withPickup = withProposedHubPickupRules(
      buildSnapshot({ partnerRules: [partnerRule(DISTRICT)] }),
      { id: HUB_ID, createdAt: HUB_CREATED_AT },
      [{ locationId: DISTRICT, isExcluded: false }],
    );
    const withoutDelivery = withProposedPartnerRules(withPickup, {
      partner: buildPartner(true),
      hubId: HUB_ID,
      rules: [],
    });

    expect(findIntroducedGaps(withPickup, withoutDelivery)).toEqual([
      expect.objectContaining({ kind: CoverageGapKind.HUB_WITHOUT_DELIVERY }),
    ]);
  });
});

describe("findExclusionsWithoutCoverage", () => {
  it("accepts an exclusion under an included ancestor", () => {
    const rules = [
      { locationId: DISTRICT, isExcluded: false },
      { locationId: MUNICIPALITY, isExcluded: true },
    ];

    expect(findExclusionsWithoutCoverage(rules, CHAINS)).toEqual([]);
  });

  it("rejects an exclusion with no included ancestor in the set", () => {
    const rules = [{ locationId: MUNICIPALITY, isExcluded: true }];

    expect(findExclusionsWithoutCoverage(rules, CHAINS)).toEqual([MUNICIPALITY]);
  });

  it("does not count an excluded ancestor as coverage", () => {
    const rules = [
      { locationId: DISTRICT, isExcluded: true },
      { locationId: MUNICIPALITY, isExcluded: true },
    ];

    expect(findExclusionsWithoutCoverage(rules, CHAINS)).toEqual([DISTRICT, MUNICIPALITY]);
  });
});

describe("diffCoverageRules", () => {
  it("separates deletions, creations and changed rules", () => {
    const stored = [
      { id: "1", locationId: "kept", isExcluded: false, priority: 0 },
      { id: "2", locationId: "changed", isExcluded: false, priority: 0 },
      { id: "3", locationId: "removed", isExcluded: false, priority: 0 },
    ];
    const proposedChanged = { locationId: "changed", isExcluded: false, priority: 5 };
    const proposedAdded = { locationId: "added", isExcluded: true, priority: 0 };
    const proposed = [
      { locationId: "kept", isExcluded: false, priority: 0 },
      proposedChanged,
      proposedAdded,
    ];

    const diff = diffCoverageRules(stored, proposed);

    expect(diff.idsToDelete).toEqual(["3"]);
    expect(diff.rulesToCreate).toEqual([proposedAdded]);
    expect(diff.rulesToUpdate).toEqual([{ id: "2", rule: proposedChanged }]);
  });
});
