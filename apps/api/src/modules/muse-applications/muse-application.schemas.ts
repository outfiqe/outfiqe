import {
  MUSE_APPLICATION_MAX_PHOTOS,
  MUSE_APPLICATION_MIN_PHOTOS,
  MUSE_CONTENT_EXPERIENCE_MAX_LENGTH,
  MUSE_INTERNAL_NOTE_MAX_LENGTH,
  MUSE_INTERNAL_NOTE_MIN_LENGTH,
  MUSE_INTRODUCTION_MAX_LENGTH,
  MUSE_INTRODUCTION_MIN_LENGTH,
  MUSE_PREFERRED_CHANNEL_MAX_LENGTH,
  MUSE_REVIEW_MESSAGE_MAX_LENGTH,
  MUSE_REVIEW_MESSAGE_MIN_LENGTH,
  MUSE_STYLE_INTEREST_MAX,
  MUSE_STYLE_INTEREST_MIN,
  MUSE_STYLE_INTEREST_VALUES,
  MUSE_WHY_MUSE_MAX_LENGTH,
  MUSE_WHY_MUSE_MIN_LENGTH,
} from "@outfiqe/utils";
import { z } from "zod";

import {
  MuseApplicationMethod,
  MuseApplicationStatus,
  MuseSocialPlatform,
} from "#generated/prisma/enums.js";

import {
  MUSE_REVIEW_LIST_DEFAULT_PAGE_SIZE,
  MUSE_REVIEW_LIST_MAX_PAGE_SIZE,
  MUSE_REVIEW_SEARCH_MAX_LENGTH,
} from "./muse-application.constants.js";

const MAX_SOCIAL_PROFILE_INPUT_LENGTH = 300;
const MIN_UPDATED_FIELD_COUNT = 1;
const MAX_TERMS_VERSION_LENGTH = 32;
const NO_SOCIAL_FIELDS = 0;

const introductionSchema = z
  .string()
  .trim()
  .min(MUSE_INTRODUCTION_MIN_LENGTH)
  .max(MUSE_INTRODUCTION_MAX_LENGTH);
const whyMuseSchema = z.string().trim().min(MUSE_WHY_MUSE_MIN_LENGTH).max(MUSE_WHY_MUSE_MAX_LENGTH);
const styleInterestsSchema = z
  .array(z.enum(MUSE_STYLE_INTEREST_VALUES))
  .min(MUSE_STYLE_INTEREST_MIN)
  .max(MUSE_STYLE_INTEREST_MAX)
  .refine((styleInterests) => new Set(styleInterests).size === styleInterests.length, {
    message: "Pick each style interest only once.",
  });
const contentExperienceSchema = z.string().trim().max(MUSE_CONTENT_EXPERIENCE_MAX_LENGTH);
const preferredChannelSchema = z.string().trim().max(MUSE_PREFERRED_CHANNEL_MAX_LENGTH);

const socialPlatformSchema = z.enum(MuseSocialPlatform);
const socialProfileInputSchema = z.string().trim().min(1).max(MAX_SOCIAL_PROFILE_INPUT_LENGTH);

const outfitPhotoAssetIdsSchema = z
  .array(z.uuid())
  .min(MUSE_APPLICATION_MIN_PHOTOS)
  .max(MUSE_APPLICATION_MAX_PHOTOS)
  .refine((assetIds) => new Set(assetIds).size === assetIds.length, {
    message: "Each photo must be different.",
  });

const profileConfirmationFields = {
  profileIsPublic: z.literal(true),
  profileHasFashionContent: z.literal(true),
  ownsProfile: z.literal(true),
};

const answerFields = {
  introduction: introductionSchema,
  whyMuse: whyMuseSchema,
  styleInterests: styleInterestsSchema,
  contentExperience: contentExperienceSchema.optional(),
  preferredChannel: preferredChannelSchema.optional(),
};

const consentFields = {
  termsVersion: z.string().min(1).max(MAX_TERMS_VERSION_LENGTH),
  acceptsTerms: z.literal(true),
  confirmsAccuracy: z.literal(true),
  confirmsContentRights: z.literal(true),
  consentsToReview: z.literal(true),
  marketingOptIn: z.boolean().optional(),
};

const socialProfileSubmissionSchema = z.object({
  method: z.literal(MuseApplicationMethod.SOCIAL_PROFILE),
  socialPlatform: socialPlatformSchema,
  socialProfile: socialProfileInputSchema,
  ...profileConfirmationFields,
  ...answerFields,
  ...consentFields,
});

const outfitPhotosSubmissionSchema = z.object({
  method: z.literal(MuseApplicationMethod.OUTFIT_PHOTOS),
  imageAssetIds: outfitPhotoAssetIdsSchema,
  ...answerFields,
  ...consentFields,
});

const onPlatformSubmissionSchema = z
  .object({
    method: z.literal(MuseApplicationMethod.ON_PLATFORM),
    socialPlatform: socialPlatformSchema.optional(),
    socialProfile: socialProfileInputSchema.optional(),
    profileIsPublic: z.literal(true).optional(),
    profileHasFashionContent: z.literal(true).optional(),
    ownsProfile: z.literal(true).optional(),
    ...answerFields,
    ...consentFields,
  })
  .refine(
    ({ socialPlatform, socialProfile, profileIsPublic, profileHasFashionContent, ownsProfile }) => {
      const socialFields = [
        socialPlatform,
        socialProfile,
        profileIsPublic,
        profileHasFashionContent,
        ownsProfile,
      ];
      const providedFieldCount = socialFields.filter((field) => field !== undefined).length;
      return providedFieldCount === NO_SOCIAL_FIELDS || providedFieldCount === socialFields.length;
    },
    {
      message: "A social profile needs the platform, the profile and all confirmations.",
      path: ["socialProfile"],
    },
  );

export const createMuseApplicationSchema = z.discriminatedUnion("method", [
  socialProfileSubmissionSchema,
  outfitPhotosSubmissionSchema,
  onPlatformSubmissionSchema,
]);

const hasSocialProfileUpdate = (update: {
  socialPlatform?: unknown;
  socialProfile?: unknown;
}): boolean => update.socialPlatform !== undefined || update.socialProfile !== undefined;

export const updateMuseApplicationSchema = z
  .object({
    introduction: introductionSchema.optional(),
    whyMuse: whyMuseSchema.optional(),
    styleInterests: styleInterestsSchema.optional(),
    contentExperience: contentExperienceSchema.optional(),
    preferredChannel: preferredChannelSchema.optional(),
    socialPlatform: socialPlatformSchema.optional(),
    socialProfile: socialProfileInputSchema.optional(),
    profileIsPublic: z.literal(true).optional(),
    profileHasFashionContent: z.literal(true).optional(),
    ownsProfile: z.literal(true).optional(),
    imageAssetIds: outfitPhotoAssetIdsSchema.optional(),
  })
  .refine((update) => Object.keys(update).length >= MIN_UPDATED_FIELD_COUNT, {
    message: "Send at least one field to change.",
  })
  .refine(
    (update) =>
      !hasSocialProfileUpdate(update) ||
      (update.socialPlatform !== undefined &&
        update.socialProfile !== undefined &&
        update.profileIsPublic === true &&
        update.profileHasFashionContent === true &&
        update.ownsProfile === true),
    {
      message: "Changing the social profile needs the platform, the profile and all confirmations.",
      path: ["socialProfile"],
    },
  );

export type CreateMuseApplicationBody = z.infer<typeof createMuseApplicationSchema>;
export type UpdateMuseApplicationBody = z.infer<typeof updateMuseApplicationSchema>;

export const museApplicationIdParamSchema = z.object({ id: z.uuid() });

export const listMuseApplicationsQuerySchema = z.object({
  status: z.enum(MuseApplicationStatus).optional(),
  q: z.string().trim().min(1).max(MUSE_REVIEW_SEARCH_MAX_LENGTH).optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MUSE_REVIEW_LIST_MAX_PAGE_SIZE)
    .default(MUSE_REVIEW_LIST_DEFAULT_PAGE_SIZE),
});

const reviewMessageSchema = z
  .string()
  .trim()
  .min(MUSE_REVIEW_MESSAGE_MIN_LENGTH)
  .max(MUSE_REVIEW_MESSAGE_MAX_LENGTH);

export const rejectMuseApplicationSchema = z.object({ reason: reviewMessageSchema });
export const requestMuseApplicationInfoSchema = z.object({ message: reviewMessageSchema });
export const addMuseApplicationNoteSchema = z.object({
  body: z.string().trim().min(MUSE_INTERNAL_NOTE_MIN_LENGTH).max(MUSE_INTERNAL_NOTE_MAX_LENGTH),
});

export type MuseApplicationIdParam = z.infer<typeof museApplicationIdParamSchema>;
export type ListMuseApplicationsQuery = z.infer<typeof listMuseApplicationsQuerySchema>;
export type RejectMuseApplicationBody = z.infer<typeof rejectMuseApplicationSchema>;
export type RequestMuseApplicationInfoBody = z.infer<typeof requestMuseApplicationInfoSchema>;
export type AddMuseApplicationNoteBody = z.infer<typeof addMuseApplicationNoteSchema>;
