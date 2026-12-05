import type { AppError } from "#middlewares/error-handler.js";
import { locationService } from "#modules/locations/location.service.js";
import type { LocationDescription } from "#modules/locations/location.types.js";

import { coverageErrors } from "./coverage.errors.js";
import type { CoverageRuleInput } from "./coverage.types.js";
import { findExclusionsWithoutCoverage } from "./coverage.utils.js";

const NO_EXCLUSIONS = 0;
const NO_RULES = 0;

export const coverageRuleService = {
  async assertRulesAreValid(params: {
    rules: readonly CoverageRuleInput[];
    countryCode: string;
    notInCountryError: () => AppError;
  }): Promise<void> {
    const { rules, countryCode, notInCountryError } = params;
    if (rules.length === NO_RULES) return;
    const locationIds = rules.map(({ locationId }) => locationId);

    const locationStates = await locationService.findAssignmentStates(locationIds);
    const allInCountry =
      locationStates.length === locationIds.length &&
      locationStates.every((state) => state.countryCode === countryCode);
    if (!allInCountry) throw notInCountryError();

    const chainsByLocationId = await locationService.findChains(locationIds);
    const unsupportedExclusions = findExclusionsWithoutCoverage(rules, chainsByLocationId);
    if (unsupportedExclusions.length > NO_EXCLUSIONS)
      throw coverageErrors.exclusionWithoutCoverage();
  },

  async describeLocations(
    locationIds: readonly string[],
  ): Promise<Map<string, LocationDescription>> {
    const descriptions = await locationService.describeMany([...new Set(locationIds)]);
    return new Map(descriptions.map((description) => [description.id, description]));
  },
};
