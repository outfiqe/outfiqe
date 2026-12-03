import { MUSE_SOCIAL_PLATFORM, MUSE_STYLE_INTEREST_VALUES } from "@outfiqe/utils";
import { z } from "zod";

import {
  MUSE_APPLICATION_METHOD,
  MUSE_DRAFT_STORAGE_KEY_PREFIX,
  MUSE_DRAFT_VERSION,
} from "../constants/museApplication.constants";
import type { MuseApplicationFormValues } from "../schemas/museApplicationForm.schema";

const draftPhotoSchema = z.object({ assetId: z.string(), url: z.string() });

const museDraftSchema = z.object({
  version: z.literal(MUSE_DRAFT_VERSION),
  method: z.enum(MUSE_APPLICATION_METHOD),
  socialPlatform: z.enum(MUSE_SOCIAL_PLATFORM),
  socialProfile: z.string(),
  introduction: z.string(),
  whyMuse: z.string(),
  styleInterests: z.array(z.enum(MUSE_STYLE_INTEREST_VALUES)),
  contentExperience: z.string(),
  preferredChannel: z.string(),
  photos: z.array(draftPhotoSchema),
});

export type MuseDraft = z.infer<typeof museDraftSchema>;
export type MuseDraftPhoto = z.infer<typeof draftPhotoSchema>;

const buildDraftStorageKey = (userId: string): string =>
  `${MUSE_DRAFT_STORAGE_KEY_PREFIX}${userId}`;

export const isMuseDraftEmpty = (draft: MuseDraft): boolean =>
  draft.socialProfile.trim() === "" &&
  draft.introduction.trim() === "" &&
  draft.whyMuse.trim() === "" &&
  draft.styleInterests.length === 0 &&
  draft.contentExperience.trim() === "" &&
  draft.preferredChannel.trim() === "" &&
  draft.photos.length === 0;

export const clearMuseDraft = (userId: string): void => {
  try {
    window.localStorage.removeItem(buildDraftStorageKey(userId));
  } catch {
    return;
  }
};

export const saveMuseDraft = (userId: string, draft: MuseDraft): void => {
  if (isMuseDraftEmpty(draft)) {
    clearMuseDraft(userId);
    return;
  }
  try {
    window.localStorage.setItem(buildDraftStorageKey(userId), JSON.stringify(draft));
  } catch {
    return;
  }
};

export const loadMuseDraft = (userId: string): MuseDraft | null => {
  try {
    const storedDraft = window.localStorage.getItem(buildDraftStorageKey(userId));
    if (storedDraft === null) return null;
    const { success, data } = museDraftSchema.safeParse(JSON.parse(storedDraft));
    if (success) return data;
    clearMuseDraft(userId);
    return null;
  } catch {
    clearMuseDraft(userId);
    return null;
  }
};

export const buildMuseDraft = (
  values: MuseApplicationFormValues,
  uploadedPhotos: MuseDraftPhoto[],
): MuseDraft => ({
  version: MUSE_DRAFT_VERSION,
  method: values.method,
  socialPlatform: values.socialPlatform,
  socialProfile: values.socialProfile,
  introduction: values.introduction,
  whyMuse: values.whyMuse,
  styleInterests: values.styleInterests,
  contentExperience: values.contentExperience,
  preferredChannel: values.preferredChannel,
  photos: uploadedPhotos,
});
