import {
  MUSE_APPLICATION_MAX_PHOTOS,
  MUSE_APPLICATION_MIN_PHOTOS,
  MUSE_CONTENT_EXPERIENCE_MAX_LENGTH,
  MUSE_INTRODUCTION_MAX_LENGTH,
  MUSE_INTRODUCTION_MIN_LENGTH,
  MUSE_PREFERRED_CHANNEL_MAX_LENGTH,
  MUSE_SOCIAL_PLATFORM,
  MUSE_STYLE_INTEREST_MAX,
  MUSE_STYLE_INTEREST_MIN,
  MUSE_STYLE_INTEREST_VALUES,
  MUSE_WHY_MUSE_MAX_LENGTH,
  MUSE_WHY_MUSE_MIN_LENGTH,
  normalizeMuseSocialProfile,
} from "@outfiqe/utils";
import { z } from "zod";

import {
  FORM_MODE,
  type FormMode,
  MUSE_APPLICATION_METHOD,
} from "../constants/museApplication.constants";

const requiredCheckbox = (message: string) => z.boolean().refine((isChecked) => isChecked, message);

export const buildMuseApplicationFormSchema = (mode: FormMode) =>
  z
    .object({
      method: z.enum(MUSE_APPLICATION_METHOD),
      socialPlatform: z.enum(MUSE_SOCIAL_PLATFORM),
      socialProfile: z.string().trim(),
      profileIsPublic: z.boolean(),
      profileHasFashionContent: z.boolean(),
      ownsProfile: z.boolean(),
      keepsExistingPhotos: z.boolean(),
      introduction: z
        .string()
        .trim()
        .min(
          MUSE_INTRODUCTION_MIN_LENGTH,
          `Tell us a little more about yourself (at least ${MUSE_INTRODUCTION_MIN_LENGTH} characters).`,
        )
        .max(
          MUSE_INTRODUCTION_MAX_LENGTH,
          `Keep this under ${MUSE_INTRODUCTION_MAX_LENGTH} characters.`,
        ),
      whyMuse: z
        .string()
        .trim()
        .min(
          MUSE_WHY_MUSE_MIN_LENGTH,
          `Tell us a little more about why (at least ${MUSE_WHY_MUSE_MIN_LENGTH} characters).`,
        )
        .max(MUSE_WHY_MUSE_MAX_LENGTH, `Keep this under ${MUSE_WHY_MUSE_MAX_LENGTH} characters.`),
      styleInterests: z
        .array(z.enum(MUSE_STYLE_INTEREST_VALUES))
        .min(MUSE_STYLE_INTEREST_MIN, "Pick at least one style.")
        .max(MUSE_STYLE_INTEREST_MAX, `Pick up to ${MUSE_STYLE_INTEREST_MAX} styles.`),
      contentExperience: z
        .string()
        .trim()
        .max(
          MUSE_CONTENT_EXPERIENCE_MAX_LENGTH,
          `Keep this under ${MUSE_CONTENT_EXPERIENCE_MAX_LENGTH} characters.`,
        ),
      preferredChannel: z
        .string()
        .trim()
        .max(
          MUSE_PREFERRED_CHANNEL_MAX_LENGTH,
          `Keep this under ${MUSE_PREFERRED_CHANNEL_MAX_LENGTH} characters.`,
        ),
      acceptsTerms:
        mode === FORM_MODE.CREATE
          ? requiredCheckbox("Accept the muse terms to continue.")
          : z.boolean(),
      confirmsAccuracy:
        mode === FORM_MODE.CREATE
          ? requiredCheckbox("Confirm that your answers are true to continue.")
          : z.boolean(),
      confirmsContentRights:
        mode === FORM_MODE.CREATE
          ? requiredCheckbox("Confirm you have the rights to your photos and content to continue.")
          : z.boolean(),
      consentsToReview:
        mode === FORM_MODE.CREATE
          ? requiredCheckbox("Agree to the review of your application to continue.")
          : z.boolean(),
      marketingOptIn: z.boolean(),
    })
    .superRefine((values, context) => {
      const isSocialProfileOptional = values.method === MUSE_APPLICATION_METHOD.ON_PLATFORM;
      const needsSocialProfile = values.method === MUSE_APPLICATION_METHOD.SOCIAL_PROFILE;
      const hasSocialProfile = values.socialProfile !== "";
      if (!needsSocialProfile && !(isSocialProfileOptional && hasSocialProfile)) return;

      if (!hasSocialProfile) {
        context.addIssue({
          code: "custom",
          path: ["socialProfile"],
          message: "Enter your username or a link to your profile.",
        });
      } else if (!normalizeMuseSocialProfile(values.socialPlatform, values.socialProfile)) {
        context.addIssue({
          code: "custom",
          path: ["socialProfile"],
          message: "That doesn't look like a valid username or link for this platform.",
        });
      }

      const confirmations = [
        { field: "profileIsPublic", isChecked: values.profileIsPublic },
        { field: "profileHasFashionContent", isChecked: values.profileHasFashionContent },
        { field: "ownsProfile", isChecked: values.ownsProfile },
      ] as const;
      for (const { field, isChecked } of confirmations) {
        if (!isChecked) {
          context.addIssue({
            code: "custom",
            path: [field],
            message: "Please confirm this to apply with your social profile.",
          });
        }
      }
    });

export type MuseApplicationFormValues = z.infer<ReturnType<typeof buildMuseApplicationFormSchema>>;

export const hasEnoughOutfitPhotos = (uploadedPhotoCount: number): boolean =>
  uploadedPhotoCount >= MUSE_APPLICATION_MIN_PHOTOS &&
  uploadedPhotoCount <= MUSE_APPLICATION_MAX_PHOTOS;

export const OUTFIT_PHOTO_COUNT_MESSAGE = `Add ${MUSE_APPLICATION_MIN_PHOTOS} to ${MUSE_APPLICATION_MAX_PHOTOS} photos.`;

export const MUSE_APPLICATION_FORM_SCHEMA_BY_MODE = {
  [FORM_MODE.CREATE]: buildMuseApplicationFormSchema(FORM_MODE.CREATE),
  [FORM_MODE.EDIT]: buildMuseApplicationFormSchema(FORM_MODE.EDIT),
};
