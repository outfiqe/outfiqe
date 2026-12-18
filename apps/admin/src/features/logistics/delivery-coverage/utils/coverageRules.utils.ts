import type { SelectedLocation } from "@/features/locations";

import type {
  CoverageGap,
  CoverageRuleBody,
  CoverageRuleView,
  PartnerCoverageRuleBody,
  PartnerCoverageRuleView,
} from "../api/coverageSchemas";
import { FIRST_COVERAGE_PRIORITY, NO_COVERAGE_GAPS } from "../constants/coverage.constants";

export type CoverageRuleDraft = {
  locationId: string;
  label: string;
  isExcluded: boolean;
  priority: number;
};

export const toHubRuleDrafts = (rules: CoverageRuleView[]): CoverageRuleDraft[] =>
  rules.map(({ locationId, label, isExcluded }) => ({
    locationId,
    label,
    isExcluded,
    priority: FIRST_COVERAGE_PRIORITY,
  }));

export const toPartnerRuleDrafts = (
  rules: PartnerCoverageRuleView[],
  hubId: string,
): CoverageRuleDraft[] =>
  rules
    .filter((rule) => rule.hubId === hubId)
    .map(({ locationId, label, isExcluded, priority }) => ({
      locationId,
      label,
      isExcluded,
      priority,
    }));

export const toSelectedLocations = (rules: CoverageRuleDraft[]): SelectedLocation[] =>
  rules.map(({ locationId, label }) => ({ id: locationId, label }));

export const applyLocationSelection = (
  rules: CoverageRuleDraft[],
  selectedLocations: SelectedLocation[],
): CoverageRuleDraft[] =>
  selectedLocations.map(
    ({ id, label }) =>
      rules.find(({ locationId }) => locationId === id) ?? {
        locationId: id,
        label,
        isExcluded: false,
        priority: FIRST_COVERAGE_PRIORITY,
      },
  );

export const changeRule = (
  rules: CoverageRuleDraft[],
  locationId: string,
  change: Partial<Pick<CoverageRuleDraft, "isExcluded" | "priority">>,
): CoverageRuleDraft[] =>
  rules.map((rule) => (rule.locationId === locationId ? { ...rule, ...change } : rule));

export const toHubRuleBodies = (rules: CoverageRuleDraft[]): CoverageRuleBody[] =>
  rules.map(({ locationId, isExcluded }) => ({ locationId, isExcluded }));

export const toPartnerRuleBodies = (rules: CoverageRuleDraft[]): PartnerCoverageRuleBody[] =>
  rules.map(({ locationId, isExcluded, priority }) => ({ locationId, isExcluded, priority }));

export const hasCoverageGaps = (gaps: CoverageGap[]): boolean => gaps.length > NO_COVERAGE_GAPS;
