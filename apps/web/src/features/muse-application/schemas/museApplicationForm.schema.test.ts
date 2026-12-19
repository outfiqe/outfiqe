import { describe, expect, it } from "vitest";

import { FORM_MODE, MUSE_APPLICATION_METHOD } from "../constants/museApplication.constants";
import { EMPTY_MUSE_APPLICATION_FORM_VALUES } from "../utils/museApplicationPayload";
import {
  hasEnoughOutfitPhotos,
  MUSE_APPLICATION_FORM_SCHEMA_BY_MODE,
  type MuseApplicationFormValues,
} from "./museApplicationForm.schema";

const validSocialValues: MuseApplicationFormValues = {
  ...EMPTY_MUSE_APPLICATION_FORM_VALUES,
  socialProfile: "@ava.styles",
  profileIsPublic: true,
  profileHasFashionContent: true,
  ownsProfile: true,
  introduction: "I style thrifted pieces for friends and family.",
  whyMuse: "I want to show real people wearing real clothes.",
  styleInterests: ["minimal"],
  acceptsTerms: true,
  confirmsAccuracy: true,
  confirmsContentRights: true,
  consentsToReview: true,
};

const createSchema = MUSE_APPLICATION_FORM_SCHEMA_BY_MODE[FORM_MODE.CREATE];
const editSchema = MUSE_APPLICATION_FORM_SCHEMA_BY_MODE[FORM_MODE.EDIT];

const findIssuePaths = (values: MuseApplicationFormValues, schema = createSchema): string[] => {
  const { success, error } = schema.safeParse(values);
  return success ? [] : error.issues.map((issue) => issue.path.join("."));
};

describe("muse application form schema", () => {
  it("accepts a complete social profile application", () => {
    expect(createSchema.safeParse(validSocialValues).success).toBe(true);
  });

  it("accepts a photo application without social fields", () => {
    const photoValues = {
      ...validSocialValues,
      method: MUSE_APPLICATION_METHOD.OUTFIT_PHOTOS,
      socialProfile: "",
      profileIsPublic: false,
      profileHasFashionContent: false,
      ownsProfile: false,
    };

    expect(createSchema.safeParse(photoValues).success).toBe(true);
  });

  it("rejects a social profile the platform could not own", () => {
    const paths = findIssuePaths({ ...validSocialValues, socialProfile: "not a profile!!" });

    expect(paths).toContain("socialProfile");
  });

  it("asks for the profile when it is empty", () => {
    expect(findIssuePaths({ ...validSocialValues, socialProfile: "" })).toContain("socialProfile");
  });

  it("requires each of the three profile confirmations separately", () => {
    const paths = findIssuePaths({
      ...validSocialValues,
      profileIsPublic: false,
      profileHasFashionContent: false,
      ownsProfile: false,
    });

    expect(paths).toEqual(
      expect.arrayContaining(["profileIsPublic", "profileHasFashionContent", "ownsProfile"]),
    );
  });

  it("requires each of the four consents separately but not the marketing one", () => {
    const paths = findIssuePaths({
      ...validSocialValues,
      acceptsTerms: false,
      confirmsAccuracy: false,
      confirmsContentRights: false,
      consentsToReview: false,
      marketingOptIn: false,
    });

    expect(paths).toEqual(
      expect.arrayContaining([
        "acceptsTerms",
        "confirmsAccuracy",
        "confirmsContentRights",
        "consentsToReview",
      ]),
    );
    expect(paths).not.toContain("marketingOptIn");
  });

  it("does not ask for consents when editing an application", () => {
    const paths = findIssuePaths(
      {
        ...validSocialValues,
        acceptsTerms: false,
        confirmsAccuracy: false,
        confirmsContentRights: false,
        consentsToReview: false,
      },
      editSchema,
    );

    expect(paths).toEqual([]);
  });

  it("enforces the answer lengths and the style count", () => {
    const paths = findIssuePaths({
      ...validSocialValues,
      introduction: "too short",
      whyMuse: "x".repeat(601),
      styleInterests: [],
    });

    expect(paths).toEqual(expect.arrayContaining(["introduction", "whyMuse", "styleInterests"]));
  });

  it("allows no more than six styles", () => {
    const paths = findIssuePaths({
      ...validSocialValues,
      styleInterests: [
        "streetwear",
        "ethnic-traditional",
        "minimal",
        "thrift-vintage",
        "formal",
        "sporty",
        "boho",
      ],
    });

    expect(paths).toContain("styleInterests");
  });
});

describe("hasEnoughOutfitPhotos", () => {
  it.each([
    [2, false],
    [3, true],
    [5, true],
    [6, false],
  ])("for %i uploaded photos returns %s", (uploadedPhotoCount, expected) => {
    expect(hasEnoughOutfitPhotos(uploadedPhotoCount)).toBe(expected);
  });
});

describe("Outfiqe profile method", () => {
  const onPlatformValues = {
    ...EMPTY_MUSE_APPLICATION_FORM_VALUES,
    method: MUSE_APPLICATION_METHOD.ON_PLATFORM,
    introduction: "I style thrifted pieces for friends and family.",
    whyMuse: "I want to show real people wearing real clothes.",
    styleInterests: ["minimal" as const],
    acceptsTerms: true,
    confirmsAccuracy: true,
    confirmsContentRights: true,
    consentsToReview: true,
  };
  const schema = MUSE_APPLICATION_FORM_SCHEMA_BY_MODE[FORM_MODE.CREATE];

  it("does not need a social profile", () => {
    expect(schema.safeParse(onPlatformValues).success).toBe(true);
  });

  it("asks for the confirmations once a social profile is added", () => {
    const { success } = schema.safeParse({ ...onPlatformValues, socialProfile: "@ava" });

    expect(success).toBe(false);
  });
});
