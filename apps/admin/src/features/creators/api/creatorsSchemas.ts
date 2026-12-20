import { z } from "zod";

export const MUSE_APPLICATION_STATUSES = [
  "PENDING_REVIEW",
  "UNDER_REVIEW",
  "MORE_INFO_REQUIRED",
  "APPROVED",
  "REJECTED",
  "WITHDRAWN",
] as const;

export const MUSE_APPLICATION_METHODS = ["SOCIAL_PROFILE", "OUTFIT_PHOTOS", "ON_PLATFORM"] as const;

export const museApplicationStatusSchema = z.enum(MUSE_APPLICATION_STATUSES);
export type MuseApplicationStatusValue = z.infer<typeof museApplicationStatusSchema>;

export const museApplicationMethodSchema = z.enum(MUSE_APPLICATION_METHODS);
export type MuseApplicationMethodValue = z.infer<typeof museApplicationMethodSchema>;

const museSocialPlatformSchema = z.enum(["INSTAGRAM", "FACEBOOK", "YOUTUBE", "TIKTOK", "OTHER"]);

const applicantSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  handle: z.string(),
  avatarUrl: z.string().nullable(),
});

const staffActorSchema = z.object({ id: z.string(), name: z.string() });

export const museApplicationRowSchema = z.object({
  id: z.string(),
  status: museApplicationStatusSchema,
  method: museApplicationMethodSchema,
  submittedAt: z.string(),
  applicant: applicantSummarySchema,
  socialPlatform: museSocialPlatformSchema.nullable(),
  socialHandle: z.string().nullable(),
  photoCount: z.number(),
  hasReusedPhotos: z.boolean(),
});
export type MuseApplicationRow = z.infer<typeof museApplicationRowSchema>;

export const museApplicationPageSchema = z.object({
  applications: z.array(museApplicationRowSchema),
  nextCursor: z.string().nullable(),
});
export type MuseApplicationPage = z.infer<typeof museApplicationPageSchema>;

const museApplicationNoteSchema = z.object({
  id: z.string(),
  body: z.string(),
  createdAt: z.string(),
  author: staffActorSchema,
});
export type MuseApplicationNote = z.infer<typeof museApplicationNoteSchema>;

const museApplicationEventSchema = z.object({
  id: z.string(),
  fromStatus: museApplicationStatusSchema.nullable(),
  toStatus: museApplicationStatusSchema,
  note: z.string().nullable(),
  createdAt: z.string(),
  actor: staffActorSchema.nullable(),
});
export type MuseApplicationEvent = z.infer<typeof museApplicationEventSchema>;

const previousApplicationSchema = z.object({
  id: z.string(),
  status: museApplicationStatusSchema,
  submittedAt: z.string(),
  decidedAt: z.string().nullable(),
});

const reusedPhotoSchema = z.object({
  imageId: z.string(),
  otherApplications: z.array(
    z.object({
      id: z.string(),
      applicantName: z.string(),
      status: museApplicationStatusSchema,
    }),
  ),
});

const countSchema = z.number().int().nonnegative();
const isoTimestampSchema = z.string();

const museEligibilityCriteriaSchema = z.object({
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
export type MuseEligibilityCriteria = z.infer<typeof museEligibilityCriteriaSchema>;

const museEligibilitySnapshotSchema = z.object({
  capturedAt: isoTimestampSchema,
  eligibility: z.object({
    isEligible: z.boolean(),
    isInvited: z.boolean(),
    criteria: museEligibilityCriteriaSchema,
  }),
  signals: z.object({
    totalLooks: countSchema,
    looksHeldForReview: countSchema,
    looksSuppressed: countSchema,
    openReports: countSchema,
    upheldReports: countSchema,
    duplicateImageReports: countSchema,
    accountCreatedAt: isoTimestampSchema,
    invite: z
      .object({
        invitedBy: staffActorSchema.nullable(),
        note: z.string().nullable(),
        invitedAt: isoTimestampSchema,
      })
      .nullable(),
  }),
});
export type MuseEligibilitySnapshot = z.infer<typeof museEligibilitySnapshotSchema>;

export const museApplicationDetailSchema = z.object({
  id: z.string(),
  status: museApplicationStatusSchema,
  method: museApplicationMethodSchema,
  applicant: applicantSummarySchema.extend({
    email: z.string(),
    createdAt: z.string(),
    emailVerified: z.boolean(),
  }),
  introduction: z.string(),
  whyMuse: z.string(),
  styleInterests: z.array(z.string()),
  contentExperience: z.string().nullable(),
  preferredChannel: z.string().nullable(),
  socialProfile: z
    .object({
      platform: museSocialPlatformSchema,
      handle: z.string(),
      profileUrl: z.string(),
    })
    .nullable(),
  images: z.array(z.object({ id: z.string(), url: z.string(), sortOrder: z.number() })),
  consents: z.object({
    termsVersion: z.string(),
    termsAcceptedAt: z.string(),
    consentAccuracyAt: z.string(),
    consentContentRightsAt: z.string(),
    consentReviewProcessingAt: z.string(),
    marketingOptIn: z.boolean(),
    marketingOptInAt: z.string().nullable(),
  }),
  submittedAt: z.string(),
  decidedAt: z.string().nullable(),
  decidedBy: staffActorSchema.nullable(),
  decisionReason: z.string().nullable(),
  moreInfoRequest: z.string().nullable(),
  reapplyAllowedAt: z.string().nullable(),
  events: z.array(museApplicationEventSchema),
  notes: z.array(museApplicationNoteSchema),
  previousApplications: z.array(previousApplicationSchema),
  reusedPhotos: z.array(reusedPhotoSchema),
  eligibilitySnapshot: museEligibilitySnapshotSchema.nullable().catch(null),
});
export type MuseApplicationDetail = z.infer<typeof museApplicationDetailSchema>;

export { museApplicationNoteSchema };
