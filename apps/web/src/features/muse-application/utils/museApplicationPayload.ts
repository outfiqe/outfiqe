import {
  MUSE_SOCIAL_PLATFORM,
  MUSE_STYLE_INTEREST_VALUES,
  MUSE_TERMS_VERSION,
  type MuseStyleInterest,
} from "@outfiqe/utils";

import type {
  CreateMuseApplicationBody,
  MuseApplication,
  UpdateMuseApplicationBody,
} from "../api/museApplicationSchemas";
import {
  MUSE_APPLICATION_METHOD,
  type MuseApplicationMethodValue,
} from "../constants/museApplication.constants";
import type { MuseApplicationFormValues } from "../schemas/museApplicationForm.schema";
import type { MuseDraft } from "./museDraft";

type CreateOnPlatformSocialFields = Partial<
  Pick<
    UpdateMuseApplicationBody,
    | "socialPlatform"
    | "socialProfile"
    | "profileIsPublic"
    | "profileHasFashionContent"
    | "ownsProfile"
  >
>;

const toOptionalText = (text: string): string | undefined => (text === "" ? undefined : text);

const isMuseStyleInterest = (value: string): value is MuseStyleInterest =>
  MUSE_STYLE_INTEREST_VALUES.some((styleInterest) => styleInterest === value);

export const EMPTY_MUSE_APPLICATION_FORM_VALUES: MuseApplicationFormValues = {
  method: MUSE_APPLICATION_METHOD.SOCIAL_PROFILE,
  socialPlatform: MUSE_SOCIAL_PLATFORM.INSTAGRAM,
  socialProfile: "",
  profileIsPublic: false,
  profileHasFashionContent: false,
  ownsProfile: false,
  keepsExistingPhotos: false,
  introduction: "",
  whyMuse: "",
  styleInterests: [],
  contentExperience: "",
  preferredChannel: "",
  acceptsTerms: false,
  confirmsAccuracy: false,
  confirmsContentRights: false,
  consentsToReview: false,
  marketingOptIn: false,
};

export const buildFormValuesFromDraft = (draft: MuseDraft): MuseApplicationFormValues => ({
  ...EMPTY_MUSE_APPLICATION_FORM_VALUES,
  method: draft.method,
  socialPlatform: draft.socialPlatform,
  socialProfile: draft.socialProfile,
  introduction: draft.introduction,
  whyMuse: draft.whyMuse,
  styleInterests: draft.styleInterests,
  contentExperience: draft.contentExperience,
  preferredChannel: draft.preferredChannel,
});

export const buildFormValuesFromApplication = (
  application: MuseApplication,
): MuseApplicationFormValues => {
  const hasSocialProfile = application.socialProfileUrl !== null;
  const isOutfitPhotosMethod = application.method === MUSE_APPLICATION_METHOD.OUTFIT_PHOTOS;
  return {
    ...EMPTY_MUSE_APPLICATION_FORM_VALUES,
    method: application.method,
    socialPlatform: application.socialPlatform ?? MUSE_SOCIAL_PLATFORM.INSTAGRAM,
    socialProfile: application.socialProfileUrl ?? "",
    profileIsPublic: hasSocialProfile,
    profileHasFashionContent: hasSocialProfile,
    ownsProfile: hasSocialProfile,
    keepsExistingPhotos: isOutfitPhotosMethod,
    introduction: application.introduction,
    whyMuse: application.whyMuse,
    styleInterests: application.styleInterests.filter(isMuseStyleInterest),
    contentExperience: application.contentExperience ?? "",
    preferredChannel: application.preferredChannel ?? "",
    marketingOptIn: application.marketingOptIn,
  };
};

export const buildInitialFormValues = (
  application: MuseApplication | undefined,
  restoredDraft: MuseDraft | null,
  allowedMethods: readonly MuseApplicationMethodValue[],
): MuseApplicationFormValues => {
  if (application) return buildFormValuesFromApplication(application);
  const [preferredMethod = EMPTY_MUSE_APPLICATION_FORM_VALUES.method] = allowedMethods;
  const startingValues = restoredDraft
    ? buildFormValuesFromDraft(restoredDraft)
    : EMPTY_MUSE_APPLICATION_FORM_VALUES;
  return allowedMethods.includes(startingValues.method)
    ? startingValues
    : { ...startingValues, method: preferredMethod };
};

const buildOptionalSocialProfile = (
  values: MuseApplicationFormValues,
): CreateOnPlatformSocialFields => {
  if (values.socialProfile === "") return {};
  return {
    socialPlatform: values.socialPlatform,
    socialProfile: values.socialProfile,
    profileIsPublic: true,
    profileHasFashionContent: true,
    ownsProfile: true,
  };
};

type AnswerFields = Pick<
  CreateMuseApplicationBody,
  "introduction" | "whyMuse" | "styleInterests" | "contentExperience" | "preferredChannel"
>;

const buildAnswerFields = (values: MuseApplicationFormValues): AnswerFields => ({
  introduction: values.introduction,
  whyMuse: values.whyMuse,
  styleInterests: values.styleInterests,
  contentExperience: toOptionalText(values.contentExperience),
  preferredChannel: toOptionalText(values.preferredChannel),
});

export const buildCreateMuseApplicationBody = (
  values: MuseApplicationFormValues,
  uploadedAssetIds: string[],
): CreateMuseApplicationBody => {
  const consents = {
    termsVersion: MUSE_TERMS_VERSION,
    acceptsTerms: true,
    confirmsAccuracy: true,
    confirmsContentRights: true,
    consentsToReview: true,
    marketingOptIn: values.marketingOptIn,
  } as const;

  if (values.method === MUSE_APPLICATION_METHOD.SOCIAL_PROFILE) {
    return {
      method: MUSE_APPLICATION_METHOD.SOCIAL_PROFILE,
      socialPlatform: values.socialPlatform,
      socialProfile: values.socialProfile,
      profileIsPublic: true,
      profileHasFashionContent: true,
      ownsProfile: true,
      ...buildAnswerFields(values),
      ...consents,
    };
  }

  if (values.method === MUSE_APPLICATION_METHOD.ON_PLATFORM) {
    return {
      method: MUSE_APPLICATION_METHOD.ON_PLATFORM,
      ...buildOptionalSocialProfile(values),
      ...buildAnswerFields(values),
      ...consents,
    };
  }

  return {
    method: MUSE_APPLICATION_METHOD.OUTFIT_PHOTOS,
    imageAssetIds: uploadedAssetIds,
    ...buildAnswerFields(values),
    ...consents,
  };
};

export const buildUpdateMuseApplicationBody = (
  values: MuseApplicationFormValues,
  uploadedAssetIds: string[],
): UpdateMuseApplicationBody => {
  const answerFields = {
    ...buildAnswerFields(values),
    contentExperience: values.contentExperience,
    preferredChannel: values.preferredChannel,
  };

  if (values.method === MUSE_APPLICATION_METHOD.SOCIAL_PROFILE) {
    return {
      ...answerFields,
      socialPlatform: values.socialPlatform,
      socialProfile: values.socialProfile,
      profileIsPublic: true,
      profileHasFashionContent: true,
      ownsProfile: true,
    };
  }

  if (values.method === MUSE_APPLICATION_METHOD.ON_PLATFORM) {
    return { ...answerFields, ...buildOptionalSocialProfile(values) };
  }

  return values.keepsExistingPhotos
    ? answerFields
    : { ...answerFields, imageAssetIds: uploadedAssetIds };
};
