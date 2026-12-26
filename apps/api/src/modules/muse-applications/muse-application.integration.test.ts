import { randomUUID } from "node:crypto";

import { MUSE_APPLICANT_NOTE_MAX_LENGTH, MUSE_TERMS_VERSION } from "@outfiqe/utils";
import { millisecondsInDay } from "date-fns/constants";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import {
  CreatorStatus,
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

const authHeaderFor = (userId: string, role: UserRole = UserRole.CUSTOMER) => {
  const { accessToken } = generateTokenpair({ sub: userId, role });
  return `Bearer ${accessToken}`;
};

const submissionBody = (overrides: Record<string, unknown> = {}) => ({
  termsVersion: MUSE_TERMS_VERSION,
  acceptsTerms: true,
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

const createLegacyApplication = (
  userId: string,
  status: MuseApplicationStatus,
  overrides: { reapplyAllowedAt?: Date; method?: MuseApplicationMethod } = {},
) => {
  const now = new Date();
  return prisma.museApplication.create({
    data: {
      userId,
      method: overrides.method ?? MuseApplicationMethod.OUTFIT_PHOTOS,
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
      reapplyAllowedAt: overrides.reapplyAllowedAt,
    },
  });
};

const createApplicantWithApplication = async (status: MuseApplicationStatus) => {
  const applicant = await createPlainUser("Seeded Applicant", "seeded-applicant");
  const application = await createLegacyApplication(applicant.id, status);
  await prisma.user.update({
    where: { id: applicant.id },
    data: { creatorStatus: CreatorStatus.PENDING },
  });
  return { applicant, application };
};

describe("POST /api/muse-applications", () => {
  it("accepts an on-platform application and moves the user to PENDING", async () => {
    const applicant = await createPlainUser("Platform Applicant", "platform-applicant");

    const response = await submit(
      applicant.id,
      submissionBody({ introduction: "I style thrifted pieces around Kathmandu." }),
    );

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      method: MuseApplicationMethod.ON_PLATFORM,
      status: MuseApplicationStatus.PENDING_REVIEW,
      introduction: "I style thrifted pieces around Kathmandu.",
      socialPlatform: null,
      images: [],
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

  it("accepts an application with no note", async () => {
    const applicant = await createPlainUser("Quiet Applicant", "quiet-applicant");

    const response = await submit(applicant.id, submissionBody());

    expect(response.status).toBe(201);
    expect(response.body.data.introduction).toBe("");
  });

  it("ignores the retired social profile and photo fields", async () => {
    const applicant = await createPlainUser("Old Client", "old-client");

    const response = await submit(
      applicant.id,
      submissionBody({
        method: MuseApplicationMethod.SOCIAL_PROFILE,
        socialPlatform: MuseSocialPlatform.INSTAGRAM,
        socialProfile: "@someone",
        imageAssetIds: [randomUUID()],
      }),
    );

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      method: MuseApplicationMethod.ON_PLATFORM,
      socialPlatform: null,
      socialHandle: null,
      images: [],
    });
  });

  it("records the terms acceptance timestamps", async () => {
    const applicant = await createPlainUser("Consent Applicant", "consent-applicant");

    const response = await submit(applicant.id, submissionBody());

    const stored = await prisma.museApplication.findUniqueOrThrow({
      where: { id: response.body.data.id },
    });
    expect(stored.termsVersion).toBe(MUSE_TERMS_VERSION);
    expect(stored.termsAcceptedAt).toBeInstanceOf(Date);
    expect(stored.consentAccuracyAt).toBeInstanceOf(Date);
    expect(stored.consentContentRightsAt).toBeInstanceOf(Date);
    expect(stored.consentReviewProcessingAt).toBeInstanceOf(Date);
    expect(stored.marketingOptIn).toBe(false);
  });

  it("requires authentication", async () => {
    const response = await request(testApp).post(APPLICATIONS_PATH).send(submissionBody());

    expect(response.status).toBe(401);
  });

  it("rejects a submission that does not accept the terms", async () => {
    const applicant = await createPlainUser("No Consent", "no-consent");

    const response = await submit(applicant.id, submissionBody({ acceptsTerms: false }));

    expect(response.status).toBe(422);
    expect(await prisma.museApplication.count({ where: { userId: applicant.id } })).toBe(0);
  });

  it("stamps the marketing consent only when the applicant ticked it", async () => {
    const optedIn = await createPlainUser("Wants Updates", "wants-updates");
    const optedOut = await createPlainUser("No Updates", "no-updates");

    await submit(optedIn.id, submissionBody({ marketingOptIn: true }));
    await submit(optedOut.id, submissionBody());

    const consented = await prisma.museApplication.findFirstOrThrow({
      where: { userId: optedIn.id },
    });
    const declined = await prisma.museApplication.findFirstOrThrow({
      where: { userId: optedOut.id },
    });
    expect(consented.marketingOptIn).toBe(true);
    expect(consented.marketingOptInAt).toEqual(consented.submittedAt);
    expect(declined.marketingOptIn).toBe(false);
    expect(declined.marketingOptInAt).toBeNull();
  });

  it("rejects a note longer than the maximum", async () => {
    const applicant = await createPlainUser("Wordy Applicant", "wordy-applicant");

    const response = await submit(
      applicant.id,
      submissionBody({ introduction: "a".repeat(MUSE_APPLICANT_NOTE_MAX_LENGTH + 1) }),
    );

    expect(response.status).toBe(422);
  });

  it("rejects an outdated terms version", async () => {
    const applicant = await createPlainUser("Old Terms", "old-terms");

    const response = await submit(applicant.id, submissionBody({ termsVersion: "2020-01-01" }));

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("TERMS_OUTDATED");
  });

  it("rejects a member who is neither eligible nor invited", async () => {
    const applicant = await createPlainUser("Uninvited Applicant", "uninvited-applicant");

    const response = await request(testApp)
      .post(APPLICATIONS_PATH)
      .set("Authorization", authHeaderFor(applicant.id))
      .send(submissionBody());

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("MUSE_NOT_ELIGIBLE");
    expect(await prisma.museApplication.count({ where: { userId: applicant.id } })).toBe(0);
  });

  it("rejects a second application while one is active", async () => {
    const applicant = await createPlainUser("Double Applicant", "double-applicant");
    await submit(applicant.id, submissionBody());

    const response = await submit(applicant.id, submissionBody());

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("ACTIVE_APPLICATION_EXISTS");
  });

  it("lets only one of two simultaneous submissions through", async () => {
    const applicant = await createPlainUser("Racing Applicant", "racing-applicant");

    const responses = await Promise.all([
      submit(applicant.id, submissionBody()),
      submit(applicant.id, submissionBody()),
    ]);

    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([201, 409]);
    expect(await prisma.museApplication.count({ where: { userId: applicant.id } })).toBe(1);
  });

  it("blocks reapplying during the cooldown after a rejection", async () => {
    const applicant = await createPlainUser("Cooling Down", "cooling-down");
    const reapplyAllowedAt = new Date(Date.now() + millisecondsInDay);
    await createLegacyApplication(applicant.id, MuseApplicationStatus.REJECTED, {
      reapplyAllowedAt,
    });

    const response = await submit(applicant.id, submissionBody());

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("REAPPLY_COOLDOWN");
    expect(new Date(response.body.details.reapplyAllowedAt).getTime()).toBe(
      reapplyAllowedAt.getTime(),
    );
  });

  it("allows reapplying once the cooldown has passed", async () => {
    const applicant = await createPlainUser("Cooled Down", "cooled-down");
    await createLegacyApplication(applicant.id, MuseApplicationStatus.REJECTED, {
      reapplyAllowedAt: new Date(Date.now() - millisecondsInDay),
    });

    const response = await submit(applicant.id, submissionBody());

    expect(response.status).toBe(201);
  });

  it("rejects an admin applicant", async () => {
    const admin = await createUserWithRole("Admin Applicant", "admin-applicant", UserRole.ADMIN);

    const response = await submit(admin.id, submissionBody(), UserRole.ADMIN);

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("STAFF_CANNOT_APPLY");
  });

  it("rejects a brand owner applicant", async () => {
    const brandOwner = await createUserWithRole(
      "Brand Owner Applicant",
      "brand-owner-applicant",
      UserRole.BRAND_OWNER,
    );

    const response = await submit(brandOwner.id, submissionBody(), UserRole.BRAND_OWNER);

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("STAFF_CANNOT_APPLY");
  });

  it("rejects an already approved muse", async () => {
    const creator = await createCreator("Approved Muse", "approved-muse");

    const response = await submit(creator.id, submissionBody());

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
    await submit(applicant.id, submissionBody());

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

    const response = await request(testApp)
      .patch(MY_APPLICATION_PATH)
      .set("Authorization", authHeaderFor(applicant.id))
      .send({ introduction: "An updated note for the team." });

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe(MuseApplicationStatus.PENDING_REVIEW);
    expect(response.body.data.introduction).toBe("An updated note for the team.");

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

  it("resubmits with an empty note", async () => {
    const { applicant } = await createApplicantWithApplication(
      MuseApplicationStatus.MORE_INFO_REQUIRED,
    );

    const response = await request(testApp)
      .patch(MY_APPLICATION_PATH)
      .set("Authorization", authHeaderFor(applicant.id))
      .send({ introduction: "" });

    expect(response.status).toBe(200);
    expect(response.body.data.introduction).toBe("");
  });

  it("refuses edits when the application is not waiting for more information", async () => {
    const { applicant } = await createApplicantWithApplication(
      MuseApplicationStatus.PENDING_REVIEW,
    );

    const response = await request(testApp)
      .patch(MY_APPLICATION_PATH)
      .set("Authorization", authHeaderFor(applicant.id))
      .send({ introduction: "An updated note for the team." });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("APPLICATION_NOT_EDITABLE");
  });

  it("returns 404 when the user has never applied", async () => {
    const applicant = await createPlainUser("Never Applied", "never-applied");

    const response = await request(testApp)
      .patch(MY_APPLICATION_PATH)
      .set("Authorization", authHeaderFor(applicant.id))
      .send({ introduction: "An updated note for the team." });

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
