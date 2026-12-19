import { randomUUID } from "node:crypto";

import { MUSE_TERMS_VERSION } from "@outfiqe/utils";
import { millisecondsInDay } from "date-fns/constants";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import {
  CreatorStatus,
  ImageProcessingPriorityTier,
  ImageProcessingQualityTier,
  ImageProcessingStatus,
  MuseApplicationMethod,
  MuseApplicationStatus,
  MuseSocialPlatform,
  UserRole,
} from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import {
  createCreator,
  createPlainUser,
  createUserWithRole,
} from "#test/integration/creator-look-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const APPLICATIONS_PATH = "/api/muse-applications";
const MY_APPLICATION_PATH = `${APPLICATIONS_PATH}/me`;
const WITHDRAW_PATH = `${MY_APPLICATION_PATH}/withdraw`;
const PHOTO_COUNT = 3;

const authHeaderFor = (userId: string, role: UserRole = UserRole.CUSTOMER) => {
  const { accessToken } = generateTokenpair({ sub: userId, role });
  return `Bearer ${accessToken}`;
};

const createPhotoAsset = (
  ownerId: string,
  overrides: { status?: ImageProcessingStatus; checksum?: string; sourceUrl?: string | null } = {},
) =>
  prisma.imageProcessingAsset.create({
    data: {
      ownerId,
      checksum: overrides.checksum ?? randomUUID().replace(/-/g, ""),
      priorityTier: ImageProcessingPriorityTier.STANDARD,
      qualityTier: ImageProcessingQualityTier.STANDARD,
      status: overrides.status ?? ImageProcessingStatus.COMPLETED,
      tempStorageKey: `temp/${randomUUID()}.jpg`,
      sourceUrl:
        overrides.sourceUrl === undefined
          ? `https://cdn.outfiqe.test/${randomUUID()}.jpg`
          : overrides.sourceUrl,
    },
  });

const createPhotoAssetIds = async (ownerId: string, count = PHOTO_COUNT) => {
  const assets = await Promise.all(Array.from({ length: count }, () => createPhotoAsset(ownerId)));
  return assets.map((asset) => asset.id);
};

const sharedFields = () => ({
  introduction: "I style thrifted pieces into everyday looks around Kathmandu.",
  whyMuse: "I want to show real people how to dress well on a student budget.",
  styleInterests: ["streetwear", "thrift-vintage"],
  termsVersion: MUSE_TERMS_VERSION,
  acceptsTerms: true,
  confirmsAccuracy: true,
  confirmsContentRights: true,
  consentsToReview: true,
});

const socialProfileBody = (overrides: Record<string, unknown> = {}) => ({
  method: MuseApplicationMethod.SOCIAL_PROFILE,
  socialPlatform: MuseSocialPlatform.INSTAGRAM,
  socialProfile: `@Muse.${randomUUID().slice(0, 8)}`,
  profileIsPublic: true,
  profileHasFashionContent: true,
  ownsProfile: true,
  ...sharedFields(),
  ...overrides,
});

const outfitPhotosBody = (imageAssetIds: string[], overrides: Record<string, unknown> = {}) => ({
  method: MuseApplicationMethod.OUTFIT_PHOTOS,
  imageAssetIds,
  ...sharedFields(),
  ...overrides,
});

const INVITE_VALIDITY_MS = 30 * millisecondsInDay;

const submit = async (
  userId: string,
  body: Record<string, unknown>,
  role: UserRole = UserRole.CUSTOMER,
) => {
  await prisma.museApplicationInvite.createMany({
    data: [{ userId, expiresAt: new Date(Date.now() + INVITE_VALIDITY_MS) }],
    skipDuplicates: true,
  });
  return request(testApp)
    .post(APPLICATIONS_PATH)
    .set("Authorization", authHeaderFor(userId, role))
    .send(body);
};

const createApplicantWithApplication = async (status: MuseApplicationStatus) => {
  const applicant = await createPlainUser("Seeded Applicant", "seeded-applicant");
  const now = new Date();
  const application = await prisma.museApplication.create({
    data: {
      userId: applicant.id,
      method: MuseApplicationMethod.OUTFIT_PHOTOS,
      status,
      introduction: "Seeded introduction that is long enough to pass.",
      whyMuse: "Seeded reason that is long enough to pass validation.",
      styleInterests: ["minimal"],
      termsVersion: MUSE_TERMS_VERSION,
      termsAcceptedAt: now,
      consentAccuracyAt: now,
      consentContentRightsAt: now,
      consentReviewProcessingAt: now,
      submittedAt: now,
    },
  });
  await prisma.user.update({
    where: { id: applicant.id },
    data: { creatorStatus: CreatorStatus.PENDING },
  });
  return { applicant, application };
};

describe("POST /api/muse-applications", () => {
  it("accepts a social profile application and moves the user to PENDING", async () => {
    const applicant = await createPlainUser("Social Applicant", "social-applicant");

    const response = await submit(
      applicant.id,
      socialProfileBody({ socialProfile: "https://www.instagram.com/Sita.Style/?igsh=1" }),
    );

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      method: MuseApplicationMethod.SOCIAL_PROFILE,
      status: MuseApplicationStatus.PENDING_REVIEW,
      socialPlatform: MuseSocialPlatform.INSTAGRAM,
      socialHandle: "sita.style",
      socialProfileUrl: "https://www.instagram.com/sita.style/",
    });

    const storedUser = await prisma.user.findUniqueOrThrow({ where: { id: applicant.id } });
    expect(storedUser.creatorStatus).toBe(CreatorStatus.PENDING);

    const events = await prisma.museApplicationEvent.findMany({
      where: { applicationId: response.body.data.id },
    });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      actorId: applicant.id,
      fromStatus: null,
      toStatus: MuseApplicationStatus.PENDING_REVIEW,
    });
  });

  it("accepts an outfit photos application and stores the photos in order", async () => {
    const applicant = await createPlainUser("Photo Applicant", "photo-applicant");
    const imageAssetIds = await createPhotoAssetIds(applicant.id);

    const response = await submit(applicant.id, outfitPhotosBody(imageAssetIds));

    expect(response.status).toBe(201);
    expect(response.body.data.images).toHaveLength(PHOTO_COUNT);
    const storedImages = await prisma.museApplicationImage.findMany({
      where: { applicationId: response.body.data.id },
      orderBy: { sortOrder: "asc" },
    });
    expect(storedImages.map((image) => image.imageAssetId)).toEqual(imageAssetIds);
  });

  it("records every consent timestamp and the marketing opt-in", async () => {
    const applicant = await createPlainUser("Consent Applicant", "consent-applicant");

    const response = await submit(applicant.id, socialProfileBody({ marketingOptIn: true }));

    const stored = await prisma.museApplication.findUniqueOrThrow({
      where: { id: response.body.data.id },
    });
    expect(stored.termsAcceptedAt).toBeInstanceOf(Date);
    expect(stored.consentAccuracyAt).toBeInstanceOf(Date);
    expect(stored.consentContentRightsAt).toBeInstanceOf(Date);
    expect(stored.consentReviewProcessingAt).toBeInstanceOf(Date);
    expect(stored.marketingOptIn).toBe(true);
    expect(stored.marketingOptInAt).toBeInstanceOf(Date);
  });

  it("requires authentication", async () => {
    const response = await request(testApp).post(APPLICATIONS_PATH).send(socialProfileBody());

    expect(response.status).toBe(401);
  });

  it("rejects a submission with a missing consent", async () => {
    const applicant = await createPlainUser("No Consent", "no-consent");

    const response = await submit(
      applicant.id,
      socialProfileBody({ confirmsContentRights: false }),
    );

    expect(response.status).toBe(422);
    expect(await prisma.museApplication.count({ where: { userId: applicant.id } })).toBe(0);
  });

  it("rejects a social profile submission without the profile confirmations", async () => {
    const applicant = await createPlainUser("No Profile Confirm", "no-profile-confirm");

    const response = await submit(applicant.id, socialProfileBody({ ownsProfile: false }));

    expect(response.status).toBe(422);
  });

  it("rejects fewer than the minimum number of photos", async () => {
    const applicant = await createPlainUser("Few Photos", "few-photos");
    const imageAssetIds = await createPhotoAssetIds(applicant.id, PHOTO_COUNT - 1);

    const response = await submit(applicant.id, outfitPhotosBody(imageAssetIds));

    expect(response.status).toBe(422);
  });

  it("rejects an outdated terms version", async () => {
    const applicant = await createPlainUser("Old Terms", "old-terms");

    const response = await submit(applicant.id, socialProfileBody({ termsVersion: "2020-01-01" }));

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("TERMS_OUTDATED");
  });

  it("rejects an invalid social profile for the chosen platform", async () => {
    const applicant = await createPlainUser("Wrong Platform", "wrong-platform");

    const response = await submit(
      applicant.id,
      socialProfileBody({ socialProfile: "https://tiktok.com/@someone" }),
    );

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("INVALID_SOCIAL_PROFILE");
  });

  it("rejects a second application while one is active", async () => {
    const applicant = await createPlainUser("Double Applicant", "double-applicant");
    await submit(applicant.id, socialProfileBody());

    const response = await submit(applicant.id, socialProfileBody());

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("ACTIVE_APPLICATION_EXISTS");
  });

  it("lets only one of two simultaneous submissions through", async () => {
    const applicant = await createPlainUser("Racing Applicant", "racing-applicant");

    const responses = await Promise.all([
      submit(applicant.id, socialProfileBody()),
      submit(applicant.id, socialProfileBody()),
    ]);

    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([201, 409]);
    expect(await prisma.museApplication.count({ where: { userId: applicant.id } })).toBe(1);
  });

  it("rejects a social profile already claimed by another live application", async () => {
    const firstApplicant = await createPlainUser("First Claimer", "first-claimer");
    const secondApplicant = await createPlainUser("Second Claimer", "second-claimer");
    const claimedProfile = `claimed.${randomUUID().slice(0, 8)}`;
    await submit(firstApplicant.id, socialProfileBody({ socialProfile: claimedProfile }));

    const response = await submit(
      secondApplicant.id,
      socialProfileBody({ socialProfile: `@${claimedProfile.toUpperCase()}` }),
    );

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("SOCIAL_PROFILE_ALREADY_SUBMITTED");
  });

  it("frees a social profile once its application is withdrawn", async () => {
    const firstApplicant = await createPlainUser("Releasing Claimer", "releasing-claimer");
    const secondApplicant = await createPlainUser("Reusing Claimer", "reusing-claimer");
    const sharedProfile = `shared.${randomUUID().slice(0, 8)}`;
    await submit(firstApplicant.id, socialProfileBody({ socialProfile: sharedProfile }));
    await request(testApp)
      .post(WITHDRAW_PATH)
      .set("Authorization", authHeaderFor(firstApplicant.id));

    const response = await submit(
      secondApplicant.id,
      socialProfileBody({ socialProfile: sharedProfile }),
    );

    expect(response.status).toBe(201);
  });

  it("rejects an image asset owned by someone else", async () => {
    const applicant = await createPlainUser("Photo Thief", "photo-thief");
    const otherUser = await createPlainUser("Photo Owner", "photo-owner");
    const foreignAssetIds = await createPhotoAssetIds(otherUser.id);

    const response = await submit(applicant.id, outfitPhotosBody(foreignAssetIds));

    expect(response.status).toBe(404);
    expect(response.body.code).toBe("IMAGE_ASSET_NOT_FOUND");
  });

  it("rejects an image asset whose processing failed", async () => {
    const applicant = await createPlainUser("Failed Photo", "failed-photo");
    const goodAssetIds = await createPhotoAssetIds(applicant.id, PHOTO_COUNT - 1);
    const failedAsset = await createPhotoAsset(applicant.id, {
      status: ImageProcessingStatus.FAILED,
    });

    const response = await submit(
      applicant.id,
      outfitPhotosBody([...goodAssetIds, failedAsset.id]),
    );

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("PHOTO_UNUSABLE");
  });

  it("rejects the same photo sent twice", async () => {
    const applicant = await createPlainUser("Duplicate Photo", "duplicate-photo");
    const [firstAssetId, secondAssetId] = await createPhotoAssetIds(applicant.id, 2);

    const response = await submit(
      applicant.id,
      outfitPhotosBody([firstAssetId ?? "", secondAssetId ?? "", firstAssetId ?? ""]),
    );

    expect(response.status).toBe(422);
  });

  it("blocks reapplying during the cooldown after a rejection", async () => {
    const applicant = await createPlainUser("Cooling Down", "cooling-down");
    const reapplyAllowedAt = new Date(Date.now() + millisecondsInDay);
    const now = new Date();
    await prisma.museApplication.create({
      data: {
        userId: applicant.id,
        method: MuseApplicationMethod.OUTFIT_PHOTOS,
        status: MuseApplicationStatus.REJECTED,
        introduction: "Rejected introduction that is long enough.",
        whyMuse: "Rejected reason that is long enough to pass.",
        styleInterests: ["minimal"],
        termsVersion: MUSE_TERMS_VERSION,
        termsAcceptedAt: now,
        consentAccuracyAt: now,
        consentContentRightsAt: now,
        consentReviewProcessingAt: now,
        submittedAt: now,
        reapplyAllowedAt,
      },
    });

    const response = await submit(applicant.id, socialProfileBody());

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("REAPPLY_COOLDOWN");
    expect(new Date(response.body.details.reapplyAllowedAt).getTime()).toBe(
      reapplyAllowedAt.getTime(),
    );
  });

  it("allows reapplying once the cooldown has passed", async () => {
    const applicant = await createPlainUser("Cooled Down", "cooled-down");
    const now = new Date();
    await prisma.museApplication.create({
      data: {
        userId: applicant.id,
        method: MuseApplicationMethod.OUTFIT_PHOTOS,
        status: MuseApplicationStatus.REJECTED,
        introduction: "Old rejected introduction that is long enough.",
        whyMuse: "Old rejected reason that is long enough to pass.",
        styleInterests: ["minimal"],
        termsVersion: MUSE_TERMS_VERSION,
        termsAcceptedAt: now,
        consentAccuracyAt: now,
        consentContentRightsAt: now,
        consentReviewProcessingAt: now,
        submittedAt: now,
        reapplyAllowedAt: new Date(Date.now() - millisecondsInDay),
      },
    });

    const response = await submit(applicant.id, socialProfileBody());

    expect(response.status).toBe(201);
  });

  it("rejects an admin applicant", async () => {
    const admin = await createUserWithRole("Admin Applicant", "admin-applicant", UserRole.ADMIN);

    const response = await submit(admin.id, socialProfileBody(), UserRole.ADMIN);

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("STAFF_CANNOT_APPLY");
  });

  it("rejects a brand owner applicant", async () => {
    const brandOwner = await createUserWithRole(
      "Brand Owner Applicant",
      "brand-owner-applicant",
      UserRole.BRAND_OWNER,
    );

    const response = await submit(brandOwner.id, socialProfileBody(), UserRole.BRAND_OWNER);

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("STAFF_CANNOT_APPLY");
  });

  it("rejects an already approved muse", async () => {
    const creator = await createCreator("Approved Muse", "approved-muse");

    const response = await submit(creator.id, socialProfileBody());

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("ALREADY_A_MUSE");
  });
});

describe("GET /api/muse-applications/me", () => {
  it("returns canApply with no application for a fresh user", async () => {
    const applicant = await createPlainUser("Fresh Viewer", "fresh-viewer");

    const response = await request(testApp)
      .get(MY_APPLICATION_PATH)
      .set("Authorization", authHeaderFor(applicant.id));

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      application: null,
      canApply: true,
      cannotApplyReason: null,
    });
  });

  it("returns the latest application without internal fields", async () => {
    const applicant = await createPlainUser("Viewing Applicant", "viewing-applicant");
    await submit(applicant.id, socialProfileBody());

    const response = await request(testApp)
      .get(MY_APPLICATION_PATH)
      .set("Authorization", authHeaderFor(applicant.id));

    expect(response.status).toBe(200);
    expect(response.body.data.canApply).toBe(false);
    expect(response.body.data.cannotApplyReason).toBe("ACTIVE_APPLICATION");
    expect(response.body.data.application.status).toBe(MuseApplicationStatus.PENDING_REVIEW);
    expect(response.body.data.application).not.toHaveProperty("decidedById");
    expect(response.body.data.application).not.toHaveProperty("events");
    expect(response.body.data.application).not.toHaveProperty("notes");
  });

  it("requires authentication", async () => {
    const response = await request(testApp).get(MY_APPLICATION_PATH);

    expect(response.status).toBe(401);
  });
});

describe("PATCH /api/muse-applications/me", () => {
  it("resubmits an application that needs more information", async () => {
    const { applicant, application } = await createApplicantWithApplication(
      MuseApplicationStatus.MORE_INFO_REQUIRED,
    );
    const newAssetIds = await createPhotoAssetIds(applicant.id);

    const response = await request(testApp)
      .patch(MY_APPLICATION_PATH)
      .set("Authorization", authHeaderFor(applicant.id))
      .send({
        introduction: "An updated introduction that explains my style in detail.",
        imageAssetIds: newAssetIds,
      });

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe(MuseApplicationStatus.PENDING_REVIEW);
    expect(response.body.data.introduction).toBe(
      "An updated introduction that explains my style in detail.",
    );
    expect(response.body.data.images).toHaveLength(PHOTO_COUNT);

    const events = await prisma.museApplicationEvent.findMany({
      where: { applicationId: application.id },
    });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      fromStatus: MuseApplicationStatus.MORE_INFO_REQUIRED,
      toStatus: MuseApplicationStatus.PENDING_REVIEW,
      actorId: applicant.id,
    });
  });

  it("refuses edits when the application is not waiting for more information", async () => {
    const { applicant } = await createApplicantWithApplication(
      MuseApplicationStatus.PENDING_REVIEW,
    );

    const response = await request(testApp)
      .patch(MY_APPLICATION_PATH)
      .set("Authorization", authHeaderFor(applicant.id))
      .send({ introduction: "An updated introduction that explains my style in detail." });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("APPLICATION_NOT_EDITABLE");
  });

  it("refuses photo changes on a social profile application", async () => {
    const applicant = await createPlainUser("Social Editor", "social-editor");
    const submitted = await submit(applicant.id, socialProfileBody());
    await prisma.museApplication.update({
      where: { id: submitted.body.data.id },
      data: { status: MuseApplicationStatus.MORE_INFO_REQUIRED },
    });
    const imageAssetIds = await createPhotoAssetIds(applicant.id);

    const response = await request(testApp)
      .patch(MY_APPLICATION_PATH)
      .set("Authorization", authHeaderFor(applicant.id))
      .send({ imageAssetIds });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("FIELD_NOT_APPLICABLE");
  });

  it("returns 404 when the user has never applied", async () => {
    const applicant = await createPlainUser("Never Applied", "never-applied");

    const response = await request(testApp)
      .patch(MY_APPLICATION_PATH)
      .set("Authorization", authHeaderFor(applicant.id))
      .send({ introduction: "An updated introduction that explains my style in detail." });

    expect(response.status).toBe(404);
  });

  it("rejects an empty update", async () => {
    const { applicant } = await createApplicantWithApplication(
      MuseApplicationStatus.MORE_INFO_REQUIRED,
    );

    const response = await request(testApp)
      .patch(MY_APPLICATION_PATH)
      .set("Authorization", authHeaderFor(applicant.id))
      .send({});

    expect(response.status).toBe(422);
  });
});

describe("POST /api/muse-applications/me/withdraw", () => {
  it("withdraws an active application and resets the creator status", async () => {
    const { applicant, application } = await createApplicantWithApplication(
      MuseApplicationStatus.UNDER_REVIEW,
    );

    const response = await request(testApp)
      .post(WITHDRAW_PATH)
      .set("Authorization", authHeaderFor(applicant.id));

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe(MuseApplicationStatus.WITHDRAWN);

    const storedUser = await prisma.user.findUniqueOrThrow({ where: { id: applicant.id } });
    expect(storedUser.creatorStatus).toBe(CreatorStatus.NONE);

    const events = await prisma.museApplicationEvent.findMany({
      where: { applicationId: application.id },
    });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      fromStatus: MuseApplicationStatus.UNDER_REVIEW,
      toStatus: MuseApplicationStatus.WITHDRAWN,
    });
  });

  it("refuses to withdraw an application that was already decided", async () => {
    const { applicant } = await createApplicantWithApplication(MuseApplicationStatus.REJECTED);

    const response = await request(testApp)
      .post(WITHDRAW_PATH)
      .set("Authorization", authHeaderFor(applicant.id));

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("APPLICATION_NOT_WITHDRAWABLE");
  });

  it("returns 404 when the user has never applied", async () => {
    const applicant = await createPlainUser("Nothing To Withdraw", "nothing-to-withdraw");

    const response = await request(testApp)
      .post(WITHDRAW_PATH)
      .set("Authorization", authHeaderFor(applicant.id));

    expect(response.status).toBe(404);
  });
});
