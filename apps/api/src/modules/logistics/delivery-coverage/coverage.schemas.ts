import { z } from "zod";

import { PLATFORM_DEFAULT_COUNTRY_CODE } from "#constants/country.constants.js";
import { countryCodeSchema } from "#lib/country.utils.js";

import {
  MAX_COVERAGE_PRIORITY,
  MAX_COVERAGE_RULES_PER_SAVE,
  MIN_COVERAGE_PRIORITY,
} from "./coverage.constants.js";

const hasNoDuplicateLocations = (rules: readonly { locationId: string }[]) =>
  new Set(rules.map(({ locationId }) => locationId)).size === rules.length;

const DUPLICATE_LOCATION_MESSAGE = "Each place can only be listed once.";

export const coverageRuleSchema = z.object({
  locationId: z.uuid(),
  isExcluded: z.boolean(),
});

export const partnerCoverageRuleSchema = coverageRuleSchema.extend({
  priority: z.number().int().min(MIN_COVERAGE_PRIORITY).max(MAX_COVERAGE_PRIORITY),
});

export const coverageRulesSchema = z
  .array(coverageRuleSchema)
  .max(MAX_COVERAGE_RULES_PER_SAVE)
  .refine(hasNoDuplicateLocations, DUPLICATE_LOCATION_MESSAGE);

export const partnerCoverageRulesSchema = z
  .array(partnerCoverageRuleSchema)
  .max(MAX_COVERAGE_RULES_PER_SAVE)
  .refine(hasNoDuplicateLocations, DUPLICATE_LOCATION_MESSAGE);

export const coverageDryRunQuerySchema = z.object({
  dryRun: z.stringbool().default(false),
});

export const coverageGapsQuerySchema = z.object({
  countryCode: countryCodeSchema.default(PLATFORM_DEFAULT_COUNTRY_CODE),
});

export type CoverageDryRunQuery = z.infer<typeof coverageDryRunQuerySchema>;
export type CoverageGapsQuery = z.infer<typeof coverageGapsQuerySchema>;
