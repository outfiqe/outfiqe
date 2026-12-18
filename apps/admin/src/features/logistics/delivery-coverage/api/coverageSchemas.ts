import { z } from "zod";

import { locationLevelSchema } from "@/features/locations/api/locationsSchemas";

export const COVERAGE_GAP_KINDS = [
  "PRICED_BUT_UNSERVED",
  "SERVED_WITHOUT_CASH",
  "HUB_WITHOUT_DELIVERY",
  "BRAND_PICKUP_UNCOVERED",
] as const;
export const coverageGapKindSchema = z.enum(COVERAGE_GAP_KINDS);
export type CoverageGapKind = z.infer<typeof coverageGapKindSchema>;

export const coverageRuleViewSchema = z.object({
  locationId: z.string(),
  label: z.string(),
  level: locationLevelSchema,
  isExcluded: z.boolean(),
});
export type CoverageRuleView = z.infer<typeof coverageRuleViewSchema>;

export const partnerCoverageRuleViewSchema = coverageRuleViewSchema.extend({
  hubId: z.string(),
  priority: z.number(),
});
export type PartnerCoverageRuleView = z.infer<typeof partnerCoverageRuleViewSchema>;

export const coverageGapSchema = z.object({
  kind: coverageGapKindSchema,
  locationId: z.string().nullable(),
  hubId: z.string().nullable(),
  brandId: z.string().nullable(),
  label: z.string(),
  detail: z.string(),
});
export type CoverageGap = z.infer<typeof coverageGapSchema>;

export const coverageGapsResponseSchema = z.object({ gaps: z.array(coverageGapSchema) });

export type CoverageRuleBody = { locationId: string; isExcluded: boolean };
export type PartnerCoverageRuleBody = CoverageRuleBody & { priority: number };
