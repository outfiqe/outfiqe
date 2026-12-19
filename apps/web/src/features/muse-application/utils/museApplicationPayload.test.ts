import { MUSE_TERMS_VERSION } from "@outfiqe/utils";
import { describe, expect, it } from "vitest";

import type { MuseApplication } from "../api/museApplicationSchemas";
import { MUSE_APPLICATION_METHOD } from "../constants/museApplication.constants";
import type { MuseApplicationFormValues } from "../schemas/museApplicationForm.schema";
import {
  buildCreateMuseApplicationBody,
  buildFormValuesFromApplication,
  buildInitialFormValues,
  buildUpdateMuseApplicationBody,
  EMPTY_MUSE_APPLICATION_FORM_VALUES,
} from "./museApplicationPayload";

const completedValues: MuseApplicationFormValues = {
  ...EMPTY_MUSE_APPLICATION_FORM_VALUES,
  socialPlatform: "INSTAGRAM",
  socialProfile: "@ava",
  profileIsPublic: true,
  profileHasFashionContent: true,
  ownsProfile: true,
  introduction: "I style thrifted pieces for friends.",
  whyMuse: "I want to show real people wearing real clothes.",
  styleInterests: ["minimal"],
  acceptsTerms: true,
  confirmsAccuracy: true,
  confirmsContentRights: true,
  consentsToReview: true,
};

const submittedApplication: MuseApplication = {
  id: "application-1",
  method: MUSE_APPLICATION_METHOD.OUTFIT_PHOTOS,
  status: "MORE_INFO_REQUIRED",
  socialPlatform: null,
  socialHandle: null,
  socialProfileUrl: null,
  introduction: "Intro that is long enough to be valid.",
  whyMuse: "Why that is long enough to be valid.",
  styleInterests: ["minimal", "not-a-real-style"],
  contentExperience: null,
  preferredChannel: "TikTok",
  termsVersion: MUSE_TERMS_VERSION,
  marketingOptIn: true,
  submittedAt: "2026-12-01T00:00:00.000Z",
  decidedAt: null,
  decisionReason: null,
  moreInfoRequest: "Add a clearer photo.",
  reapplyAllowedAt: null,
  images: [{ id: "image-1", url: "https://cdn.test/1.jpg", sortOrder: 0 }],
};

describe("buildCreateMuseApplicationBody", () => {
  it("builds a social profile submission with every consent and the terms version", () => {
    const body = buildCreateMuseApplicationBody(completedValues, []);

    expect(body).toMatchObject({
      method: MUSE_APPLICATION_METHOD.SOCIAL_PROFILE,
      socialPlatform: "INSTAGRAM",
      socialProfile: "@ava",
      profileIsPublic: true,
      profileHasFashionContent: true,
      ownsProfile: true,
      termsVersion: MUSE_TERMS_VERSION,
      acceptsTerms: true,
      confirmsAccuracy: true,
      confirmsContentRights: true,
      consentsToReview: true,
      marketingOptIn: false,
    });
    expect(body).not.toHaveProperty("imageAssetIds");
  });

  it("builds an outfit photos submission from the uploaded asset ids only", () => {
    const body = buildCreateMuseApplicationBody(
      { ...completedValues, method: MUSE_APPLICATION_METHOD.OUTFIT_PHOTOS, marketingOptIn: true },
      ["asset-1", "asset-2", "asset-3"],
    );

    expect(body).toMatchObject({
      method: MUSE_APPLICATION_METHOD.OUTFIT_PHOTOS,
      imageAssetIds: ["asset-1", "asset-2", "asset-3"],
      marketingOptIn: true,
    });
    expect(body).not.toHaveProperty("socialProfile");
  });

  it("leaves out optional answers that were left empty", () => {
    const body = buildCreateMuseApplicationBody(completedValues, []);

    expect(body.contentExperience).toBeUndefined();
    expect(body.preferredChannel).toBeUndefined();
  });
});

describe("buildUpdateMuseApplicationBody", () => {
  it("never sends consents or the method", () => {
    const body = buildUpdateMuseApplicationBody(completedValues, []);

    expect(body).not.toHaveProperty("method");
    expect(body).not.toHaveProperty("acceptsTerms");
    expect(body).not.toHaveProperty("marketingOptIn");
  });

  it("sends the platform, profile and confirmations together for a social profile", () => {
    expect(buildUpdateMuseApplicationBody(completedValues, [])).toMatchObject({
      socialPlatform: "INSTAGRAM",
      socialProfile: "@ava",
      profileIsPublic: true,
      profileHasFashionContent: true,
      ownsProfile: true,
    });
  });

  it("leaves the photos alone when the applicant keeps their current ones", () => {
    const body = buildUpdateMuseApplicationBody(
      {
        ...completedValues,
        method: MUSE_APPLICATION_METHOD.OUTFIT_PHOTOS,
        keepsExistingPhotos: true,
      },
      [],
    );

    expect(body).not.toHaveProperty("imageAssetIds");
  });

  it("sends the new photo set when the applicant replaces their photos", () => {
    const body = buildUpdateMuseApplicationBody(
      {
        ...completedValues,
        method: MUSE_APPLICATION_METHOD.OUTFIT_PHOTOS,
        keepsExistingPhotos: false,
      },
      ["asset-1", "asset-2", "asset-3"],
    );

    expect(body.imageAssetIds).toEqual(["asset-1", "asset-2", "asset-3"]);
  });

  it("lets an optional answer be cleared by sending it empty", () => {
    const body = buildUpdateMuseApplicationBody({ ...completedValues, contentExperience: "" }, []);

    expect(body.contentExperience).toBe("");
  });
});

describe("buildFormValuesFromApplication", () => {
  it("prefills the answers, keeps the current photos and drops unknown styles", () => {
    const values = buildFormValuesFromApplication(submittedApplication);

    expect(values.introduction).toBe(submittedApplication.introduction);
    expect(values.preferredChannel).toBe("TikTok");
    expect(values.styleInterests).toEqual(["minimal"]);
    expect(values.keepsExistingPhotos).toBe(true);
    expect(values.acceptsTerms).toBe(false);
  });
});

describe("buildInitialFormValues", () => {
  it("starts empty when there is neither an application nor a draft", () => {
    expect(
      buildInitialFormValues(undefined, null, [MUSE_APPLICATION_METHOD.SOCIAL_PROFILE]),
    ).toEqual(EMPTY_MUSE_APPLICATION_FORM_VALUES);
  });

  it("starts on the first allowed method when the default one is not allowed", () => {
    const values = buildInitialFormValues(undefined, null, [MUSE_APPLICATION_METHOD.ON_PLATFORM]);

    expect(values.method).toBe(MUSE_APPLICATION_METHOD.ON_PLATFORM);
  });
});

describe("Outfiqe profile applications", () => {
  const onPlatformValues: MuseApplicationFormValues = {
    ...completedValues,
    method: MUSE_APPLICATION_METHOD.ON_PLATFORM,
  };

  it("sends the social profile with its confirmations when one was added", () => {
    const body = buildCreateMuseApplicationBody(onPlatformValues, []);

    expect(body).toMatchObject({
      method: MUSE_APPLICATION_METHOD.ON_PLATFORM,
      socialPlatform: "INSTAGRAM",
      socialProfile: "@ava",
      profileIsPublic: true,
      profileHasFashionContent: true,
      ownsProfile: true,
    });
    expect(body).not.toHaveProperty("imageAssetIds");
  });

  it("leaves every social field out when no profile was added", () => {
    const body = buildCreateMuseApplicationBody({ ...onPlatformValues, socialProfile: "" }, []);

    expect(body).not.toHaveProperty("socialPlatform");
    expect(body).not.toHaveProperty("socialProfile");
    expect(body).not.toHaveProperty("ownsProfile");
  });

  it("updates only the answers and the social profile, never photos", () => {
    const body = buildUpdateMuseApplicationBody(onPlatformValues, ["asset-1"]);

    expect(body).toMatchObject({ socialProfile: "@ava", ownsProfile: true });
    expect(body).not.toHaveProperty("imageAssetIds");
  });

  it("prefills the confirmations only when the application has a social profile", () => {
    const withProfile = buildFormValuesFromApplication({
      ...submittedApplication,
      method: MUSE_APPLICATION_METHOD.ON_PLATFORM,
      images: [],
      socialPlatform: "INSTAGRAM",
      socialProfileUrl: "https://www.instagram.com/ava/",
    });
    const withoutProfile = buildFormValuesFromApplication({
      ...submittedApplication,
      method: MUSE_APPLICATION_METHOD.ON_PLATFORM,
      images: [],
    });

    expect(withProfile.ownsProfile).toBe(true);
    expect(withoutProfile.ownsProfile).toBe(false);
    expect(withoutProfile.keepsExistingPhotos).toBe(false);
  });
});
