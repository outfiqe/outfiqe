import { z } from "zod";

const countSchema = z.number().int().nonnegative();
const isoTimestampSchema = z.iso.datetime();

export const museEligibilityCriteriaSchema = z.object({
  followers: z.object({ current: countSchema, required: countSchema, met: z.boolean() }),
  qualifiedViews: z.object({
    current: countSchema,
    required: countSchema,
    windowDays: countSchema,
    met: z.boolean(),
  }),
  accountAge: z.object({
    currentDays: countSchema,
    requiredDays: countSchema,
    met: z.boolean(),
  }),
  activeWeeks: z.object({
    current: countSchema,
    required: countSchema,
    windowWeeks: countSchema,
    met: z.boolean(),
  }),
  cleanRecord: z.object({
    met: z.boolean(),
    restrictedUntil: isoTimestampSchema.nullable(),
    lastViolationAt: isoTimestampSchema.nullable(),
  }),
});

export const museEligibilitySchema = z.object({
  isEligible: z.boolean(),
  isInvited: z.boolean(),
  inviteExpiresAt: isoTimestampSchema.nullable(),
  isAlreadyMuse: z.boolean(),
  audienceMet: z.boolean(),
  criteria: museEligibilityCriteriaSchema,
});

export const museEligibilityMetricsSchema = z.object({
  qualifiedViewCount: countSchema,
  activeWeekCount: countSchema,
  lastViolationAt: isoTimestampSchema.nullable(),
});

export const museReviewerSignalsSchema = z.object({
  totalLooks: countSchema,
  looksHeldForReview: countSchema,
  looksSuppressed: countSchema,
  openReports: countSchema,
  upheldReports: countSchema,
  duplicateImageReports: countSchema,
  accountCreatedAt: isoTimestampSchema,
  invite: z
    .object({
      invitedBy: z.object({ id: z.uuid(), name: z.string() }).nullable(),
      note: z.string().nullable(),
      invitedAt: isoTimestampSchema,
    })
    .nullable(),
});

export const museEligibilitySnapshotSchema = z.object({
  capturedAt: isoTimestampSchema,
  eligibility: museEligibilitySchema,
  signals: museReviewerSignalsSchema,
});

export type MuseEligibilityCriteria = z.infer<typeof museEligibilityCriteriaSchema>;
export type MuseEligibility = z.infer<typeof museEligibilitySchema>;
export type MuseEligibilityMetrics = z.infer<typeof museEligibilityMetricsSchema>;
export type MuseReviewerSignals = z.infer<typeof museReviewerSignalsSchema>;
export type MuseEligibilitySnapshot = z.infer<typeof museEligibilitySnapshotSchema>;
