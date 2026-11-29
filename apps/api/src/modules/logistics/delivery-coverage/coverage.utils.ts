import type { LocationLevel } from "#generated/prisma/enums.js";
import type { LocationDescription } from "#modules/locations/location.types.js";

import type {
  CoveragePartner,
  HubPickupRule,
  PartnerCoverageRule,
} from "../logistics.location-coverage.types.js";
import {
  listEligiblePartnerRules,
  pickOldestCoveringHubId,
} from "../logistics.location-coverage.utils.js";
import { GAP_DETAILS } from "./coverage.constants.js";
import {
  CoverageGapKind,
  type CoverageRuleDiff,
  type CoverageRuleInput,
  type CoverageSnapshot,
  type PartnerCoverageRuleInput,
  type StoredCoverageRule,
  type UnlabelledCoverageGap,
} from "./coverage.types.js";

const KEY_SEPARATOR = ":";
const NO_ELIGIBLE_PARTNERS = 0;
const FIRST_ANCESTOR_INDEX = 1;
const NO_RULES = 0;

const KIND_SORT_ORDER = Object.values(CoverageGapKind);

const toGapKey = ({ kind, locationId, hubId, brandId }: UnlabelledCoverageGap): string =>
  [kind, locationId, hubId, brandId].join(KEY_SEPARATOR);

const chainOf = (snapshot: CoverageSnapshot, locationId: string): string[] =>
  snapshot.chainsByLocationId.get(locationId) ?? [locationId];

const describeService = (snapshot: CoverageSnapshot, locationId: string) => {
  const eligibleRules = listEligiblePartnerRules(
    chainOf(snapshot, locationId),
    snapshot.partnerRules,
  );
  return {
    isServed: eligibleRules.length > NO_ELIGIBLE_PARTNERS,
    canCollectCash: eligibleRules.some(({ partner }) => partner.supportsCod),
  };
};

const isStrictAncestor = (snapshot: CoverageSnapshot, ancestorId: string, locationId: string) =>
  chainOf(snapshot, locationId).slice(FIRST_ANCESTOR_INDEX).includes(ancestorId);

const findUnservedPricedAreas = (snapshot: CoverageSnapshot): UnlabelledCoverageGap[] => {
  const excludedLocationIds = [
    ...new Set(
      snapshot.partnerRules
        .filter(({ isExcluded }) => isExcluded)
        .map(({ locationId }) => locationId),
    ),
  ];
  return snapshot.pricedLocationIds.flatMap((pricedLocationId): UnlabelledCoverageGap[] => {
    if (!describeService(snapshot, pricedLocationId).isServed) {
      return [
        {
          kind: CoverageGapKind.PRICED_BUT_UNSERVED,
          locationId: pricedLocationId,
          hubId: null,
          brandId: null,
          detail: GAP_DETAILS.PRICED_BUT_UNSERVED,
        },
      ];
    }
    return excludedLocationIds
      .filter(
        (excludedLocationId) =>
          isStrictAncestor(snapshot, pricedLocationId, excludedLocationId) &&
          !describeService(snapshot, excludedLocationId).isServed,
      )
      .map((excludedLocationId) => ({
        kind: CoverageGapKind.PRICED_BUT_UNSERVED,
        locationId: excludedLocationId,
        hubId: null,
        brandId: null,
        detail: GAP_DETAILS.EXCLUDED_INSIDE_PRICED_AREA,
      }));
  });
};

const findServedAreasWithoutCash = (snapshot: CoverageSnapshot): UnlabelledCoverageGap[] => {
  const coveredLocationIds = snapshot.partnerRules
    .filter(({ isExcluded }) => !isExcluded)
    .map(({ locationId }) => locationId);
  const candidateLocationIds = [...new Set([...snapshot.pricedLocationIds, ...coveredLocationIds])];
  return candidateLocationIds
    .filter((locationId) => {
      const { isServed, canCollectCash } = describeService(snapshot, locationId);
      return isServed && !canCollectCash;
    })
    .map((locationId) => ({
      kind: CoverageGapKind.SERVED_WITHOUT_CASH,
      locationId,
      hubId: null,
      brandId: null,
      detail: GAP_DETAILS.SERVED_WITHOUT_CASH,
    }));
};

const findHubsWithoutDelivery = (snapshot: CoverageSnapshot): UnlabelledCoverageGap[] => {
  const hubIdsWithPickup = new Set(
    snapshot.hubPickupRules.filter(({ isExcluded }) => !isExcluded).map(({ hubId }) => hubId),
  );
  const hubIdsWithPartnerRules = new Set(snapshot.partnerRules.map(({ hubId }) => hubId));
  return snapshot.hubs
    .filter(({ id }) => hubIdsWithPickup.has(id) && !hubIdsWithPartnerRules.has(id))
    .map(({ id }) => ({
      kind: CoverageGapKind.HUB_WITHOUT_DELIVERY,
      locationId: null,
      hubId: id,
      brandId: null,
      detail: GAP_DETAILS.HUB_WITHOUT_DELIVERY,
    }));
};

const findBrandsWithUncoveredPickup = (snapshot: CoverageSnapshot): UnlabelledCoverageGap[] =>
  snapshot.brandPickupSites
    .filter(({ locationId }) => {
      if (locationId === null) return true;
      const coveringHubId = pickOldestCoveringHubId(
        chainOf(snapshot, locationId),
        snapshot.hubPickupRules,
      );
      return coveringHubId === null;
    })
    .map(({ brandId, locationId }) => ({
      kind: CoverageGapKind.BRAND_PICKUP_UNCOVERED,
      locationId,
      hubId: null,
      brandId,
      detail: GAP_DETAILS.BRAND_PICKUP_UNCOVERED,
    }));

export const computeCoverageGaps = (snapshot: CoverageSnapshot): UnlabelledCoverageGap[] => {
  const gapsByKey = new Map(
    [
      ...findUnservedPricedAreas(snapshot),
      ...findServedAreasWithoutCash(snapshot),
      ...findHubsWithoutDelivery(snapshot),
      ...findBrandsWithUncoveredPickup(snapshot),
    ].map((gap) => [toGapKey(gap), gap]),
  );
  return [...gapsByKey.values()].sort(
    (first, second) => KIND_SORT_ORDER.indexOf(first.kind) - KIND_SORT_ORDER.indexOf(second.kind),
  );
};

export const findIntroducedGaps = (
  before: CoverageSnapshot,
  after: CoverageSnapshot,
): UnlabelledCoverageGap[] => {
  const gapKeysBefore = new Set(computeCoverageGaps(before).map(toGapKey));
  return computeCoverageGaps(after).filter((gap) => !gapKeysBefore.has(toGapKey(gap)));
};

export const withProposedHubPickupRules = (
  snapshot: CoverageSnapshot,
  hub: { id: string; createdAt: Date },
  rules: readonly CoverageRuleInput[],
): CoverageSnapshot => ({
  ...snapshot,
  hubPickupRules: [
    ...snapshot.hubPickupRules.filter(({ hubId }) => hubId !== hub.id),
    ...rules.map((rule): HubPickupRule => ({
      ...rule,
      hubId: hub.id,
      hubCreatedAt: hub.createdAt,
    })),
  ],
});

export const withProposedPartnerRules = (
  snapshot: CoverageSnapshot,
  params: { partner: CoveragePartner; hubId: string; rules: readonly PartnerCoverageRuleInput[] },
): CoverageSnapshot => {
  const { partner, hubId, rules } = params;
  const proposedRules = rules.map((rule): PartnerCoverageRule => ({
    ...rule,
    partner,
    hubId,
    createdAt: new Date(),
  }));
  return {
    ...snapshot,
    partnerRules: [
      ...snapshot.partnerRules.filter(
        (rule) => !(rule.partner.id === partner.id && rule.hubId === hubId),
      ),
      ...(partner.isActive ? proposedRules : []),
    ],
  };
};

export const findExclusionsWithoutCoverage = (
  rules: readonly CoverageRuleInput[],
  chainsByLocationId: ReadonlyMap<string, string[]>,
): string[] => {
  const includedLocationIds = new Set(
    rules.filter(({ isExcluded }) => !isExcluded).map(({ locationId }) => locationId),
  );
  return rules
    .filter(({ isExcluded }) => isExcluded)
    .filter(({ locationId }) => {
      const ancestorIds = (chainsByLocationId.get(locationId) ?? []).slice(FIRST_ANCESTOR_INDEX);
      return !ancestorIds.some((ancestorId) => includedLocationIds.has(ancestorId));
    })
    .map(({ locationId }) => locationId);
};

export const diffCoverageRules = <Rule extends CoverageRuleInput & { priority?: number }>(
  storedRules: readonly StoredCoverageRule[],
  proposedRules: readonly Rule[],
): CoverageRuleDiff<Rule> => {
  const storedByLocationId = new Map(storedRules.map((stored) => [stored.locationId, stored]));
  const proposedLocationIds = new Set(proposedRules.map(({ locationId }) => locationId));
  const hasChanged = (stored: StoredCoverageRule, proposed: Rule) =>
    stored.isExcluded !== proposed.isExcluded || stored.priority !== proposed.priority;

  return {
    idsToDelete: storedRules
      .filter(({ locationId }) => !proposedLocationIds.has(locationId))
      .map(({ id }) => id),
    rulesToCreate: proposedRules.filter(({ locationId }) => !storedByLocationId.has(locationId)),
    rulesToUpdate: proposedRules.flatMap((proposed) => {
      const stored = storedByLocationId.get(proposed.locationId);
      return stored && hasChanged(stored, proposed) ? [{ id: stored.id, rule: proposed }] : [];
    }),
  };
};

export const hasAnyRules = (rules: readonly unknown[]): boolean => rules.length > NO_RULES;

export const toCoverageRuleViews = <Rule extends CoverageRuleInput>(
  rules: readonly Rule[],
  descriptionsByLocationId: ReadonlyMap<string, LocationDescription>,
): (Rule & { label: string; level: LocationLevel })[] =>
  rules.flatMap((rule) => {
    const description = descriptionsByLocationId.get(rule.locationId);
    return description ? [{ ...rule, label: description.label, level: description.level }] : [];
  });
