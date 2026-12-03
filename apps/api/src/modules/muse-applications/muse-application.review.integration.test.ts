import { randomUUID } from "node:crypto";

import { MUSE_REAPPLY_COOLDOWN_DAYS, MUSE_TERMS_VERSION } from "@outfiqe/utils";
import { subDays } from "date-fns";
import { millisecondsInDay } from "date-fns/constants";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { prisma } from "#db/prisma.js";
import { DomainEvents, eventBus } from "#events/event-bus.js";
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
import { createUserWithRole } from "#test/integration/creator-look-fixtures.js";
import { grantPlatformStaffMembership } from "#test/integration/crm-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

import { runMuseApplicationPhotoRetentionSweep } from "./muse-application.retention.js";

const APPLICATIONS_PATH = "/api/muse-applications";
const MY_APPLICATION_PATH = `${APPLICATIONS_PATH}/me`;
const DAYS_IN_COOLDOWN_TOLERANCE = 0.1;
const OLD_ENOUGH_FOR_PHOTO_RETENTION_DAYS = 91;
const RECENT_DAYS = 10;
const STILL_REOPENABLE_DAYS = 3;
const TOO_LATE_TO_REOPEN_DAYS = 20;
const REVIEW_MESSAGE = "Please link a profile that shows your outfits clearly.";

type SeedOptions = {
  status?: MuseApplicationStatus;
  applicantName?: string;
  checksums?: string[];
  submittedAt?: Date;
  decidedAt?: Date | null;
  updatedAt?: Date;
  applicantRole?: UserRole;
};

const authHeaderFor = (userId: string, role: UserRole = UserRole.CUSTOMER) => {
  const { accessToken } = generateTokenpair({ sub: userId, role });
  return `Bearer ${accessToken}`;
};

const createStaff = async () => {
  const staff = await createUserWithRole("Review Staff", "review-staff", UserRole.ADMIN);
  await grantPlatformStaffMembership(staff.id);
  return { staff, header: authHeaderFor(staff.id, UserRole.ADMIN) };
};

const creatorStatusFor = (status: MuseApplicationStatus): CreatorStatus => {
  if (status === MuseApplicationStatus.APPROVED) return CreatorStatus.APPROVED;
  if (status === MuseApplicationStatus.REJECTED) return CreatorStatus.REJECTED;
  if (status === MuseApplicationStatus.WITHDRAWN) return CreatorStatus.NONE;
  return CreatorStatus.PENDING;
};

const createPhotoAsset = (ownerId: string, checksum: string) =>
  prisma.imageProcessingAsset.create({
    data: {
      ownerId,
      checksum,
      priorityTier: ImageProcessingPriorityTier.STANDARD,
      qualityTier: ImageProcessingQualityTier.STANDARD,
      status: ImageProcessingStatus.COMPLETED,
      tempStorageKey: `temp/${randomUUID()}.jpg`,
      sourceUrl: `https://cdn.outfiqe.test/${randomUUID()}.jpg`,
    },
  });

const seedApplication = async (options: SeedOptions = {}) => {
  const status = options.status ?? MuseApplicationStatus.PENDING_REVIEW;
  const isApproved = status === MuseApplicationStatus.APPROVED;
  const applicant = await createUserWithRole(
    options.applicantName ?? "Seeded Applicant",
    "seeded-applicant",
    options.applicantRole ?? UserRole.CUSTOMER,
    { creatorStatus: creatorStatusFor(status), isCreator: isApproved },
  );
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
      submittedAt: options.submittedAt ?? now,
      decidedAt: options.decidedAt ?? null,
      ...(options.updatedAt ? { updatedAt: options.updatedAt } : {}),
    },
  });

  const assets = [];
  for (const [sortOrder, checksum] of (options.checksums ?? []).entries()) {
    const asset = await createPhotoAsset(applicant.id, checksum);
    assets.push(asset);
    await prisma.museApplicationImage.create({
      data: {
        applicationId: application.id,
        imageAssetId: asset.id,
        url: asset.sourceUrl ?? "",
        checksum,
        sortOrder,
      },
    });
  }
  return { applicant, application, assets };
};

const uniqueChecksum = () => randomUUID().replace(/-/g, "");

const post = (path: string, header: string, body: Record<string, unknown> = {}) =>
  request(testApp).post(path).set("Authorization", header).send(body);

const socialProfileSubmission = () => ({
  method: MuseApplicationMethod.SOCIAL_PROFILE,
  socialPlatform: MuseSocialPlatform.INSTAGRAM,
  socialProfile: `@Muse.${randomUUID().slice(0, 8)}`,
  profileIsPublic: true,
  profileHasFashionContent: true,
  ownsProfile: true,
  introduction: "I style thrifted pieces into everyday looks around Kathmandu.",
  whyMuse: "I want to show real people how to dress well on a student budget.",
  styleInterests: ["streetwear"],
  termsVersion: MUSE_TERMS_VERSION,
  acceptsTerms: true,
  confirmsAccuracy: true,
  confirmsContentRights: true,
  consentsToReview: true,
});

describe("staff-only access to the muse application review endpoints", () => {
  it("rejects an unauthenticated caller", async () => {
    const response = await request(testApp).get(APPLICATIONS_PATH);

    expect(response.status).toBe(401);
  });

  it("rejects a customer on every review endpoint", async () => {
    const { applicant, application } = await seedApplication();
    const customerHeader = authHeaderFor(applicant.id);
    const applicationPath = `${APPLICATIONS_PATH}/${application.id}`;

    const responses = await Promise.all([
      request(testApp).get(APPLICATIONS_PATH).set("Authorization", customerHeader),
      request(testApp).get(applicationPath).set("Authorization", customerHeader),
      post(`${applicationPath}/start-review`, customerHeader),
      post(`${applicationPath}/approve`, customerHeader),
      post(`${applicationPath}/reject`, customerHeader, { reason: REVIEW_MESSAGE }),
      post(`${applicationPath}/request-info`, customerHeader, { message: REVIEW_MESSAGE }),
      post(`${applicationPath}/reopen`, customerHeader),
      post(`${applicationPath}/notes`, customerHeader, { body: "hello" }),
    ]);

    expect(responses.map((response) => response.status)).toEqual(Array(responses.length).fill(403));
  });
});

describe("GET /api/muse-applications", () => {
  it("lists active applications by default, oldest submission first, and hides decided ones", async () => {
    const { header } = await createStaff();
    const token = randomUUID().slice(0, 8);
    const newer = await seedApplication({ applicantName: `Newer ${token}` });
    const older = await seedApplication({
      applicantName: `Older ${token}`,
      submittedAt: new Date(Date.now() - millisecondsInDay),
    });
    await seedApplication({
      applicantName: `Decided ${token}`,
      status: MuseApplicationStatus.REJECTED,
      decidedAt: new Date(),
    });

    const response = await request(testApp)
      .get(APPLICATIONS_PATH)
      .query({ q: token })
      .set("Authorization", header);

    expect(response.status).toBe(200);
    expect(response.body.data.applications.map((row: { id: string }) => row.id)).toEqual([
      older.application.id,
      newer.application.id,
    ]);
    expect(response.body.data.applications[0]).toMatchObject({
      status: MuseApplicationStatus.PENDING_REVIEW,
      method: MuseApplicationMethod.OUTFIT_PHOTOS,
      photoCount: 0,
      hasReusedPhotos: false,
      applicant: { id: older.applicant.id, name: `Older ${token}` },
    });
  });

  it("filters by status", async () => {
    const { header } = await createStaff();
    const token = randomUUID().slice(0, 8);
    await seedApplication({ applicantName: `Active ${token}` });
    const rejected = await seedApplication({
      applicantName: `Rejected ${token}`,
      status: MuseApplicationStatus.REJECTED,
      decidedAt: new Date(),
    });

    const response = await request(testApp)
      .get(APPLICATIONS_PATH)
      .query({ q: token, status: MuseApplicationStatus.REJECTED })
      .set("Authorization", header);

    expect(response.status).toBe(200);
    expect(response.body.data.applications.map((row: { id: string }) => row.id)).toEqual([
      rejected.application.id,
    ]);
  });

  it("paginates with a cursor", async () => {
    const { header } = await createStaff();
    const token = randomUUID().slice(0, 8);
    await seedApplication({
      applicantName: `First ${token}`,
      submittedAt: new Date(Date.now() - millisecondsInDay),
    });
    await seedApplication({ applicantName: `Second ${token}` });

    const firstPage = await request(testApp)
      .get(APPLICATIONS_PATH)
      .query({ q: token, limit: 1 })
      .set("Authorization", header);
    const secondPage = await request(testApp)
      .get(APPLICATIONS_PATH)
      .query({ q: token, limit: 1, cursor: firstPage.body.data.nextCursor })
      .set("Authorization", header);

    expect(firstPage.body.data.applications).toHaveLength(1);
    expect(firstPage.body.data.nextCursor).not.toBeNull();
    expect(secondPage.body.data.applications).toHaveLength(1);
    expect(secondPage.body.data.applications[0].id).not.toBe(
      firstPage.body.data.applications[0].id,
    );
    expect(secondPage.body.data.nextCursor).toBeNull();
  });

  it("flags applications whose photos another applicant also submitted", async () => {
    const { header } = await createStaff();
    const token = randomUUID().slice(0, 8);
    const sharedChecksum = uniqueChecksum();
    const reusing = await seedApplication({
      applicantName: `Reusing ${token}`,
      checksums: [sharedChecksum, uniqueChecksum()],
    });
    await seedApplication({ applicantName: `Original ${token}`, checksums: [sharedChecksum] });
    const unique = await seedApplication({
      applicantName: `Unique ${token}`,
      checksums: [uniqueChecksum()],
    });

    const response = await request(testApp)
      .get(APPLICATIONS_PATH)
      .query({ q: token })
      .set("Authorization", header);

    const rowsById = new Map(
      response.body.data.applications.map((row: { id: string }) => [row.id, row]),
    );
    expect(rowsById.get(reusing.application.id)).toMatchObject({
      hasReusedPhotos: true,
      photoCount: 2,
    });
    expect(rowsById.get(unique.application.id)).toMatchObject({ hasReusedPhotos: false });
  });

  it("rejects an unknown status filter", async () => {
    const { header } = await createStaff();

    const response = await request(testApp)
      .get(APPLICATIONS_PATH)
      .query({ status: "NOT_A_STATUS" })
      .set("Authorization", header);

    expect(response.status).toBe(422);
  });
});

describe("GET /api/muse-applications/:id", () => {
  it("returns the full detail with events, notes, previous applications and reused photos", async () => {
    const { staff, header } = await createStaff();
    const sharedChecksum = uniqueChecksum();
    const original = await seedApplication({
      applicantName: "Original Owner",
      checksums: [sharedChecksum],
    });
    const { applicant, application } = await seedApplication({
      applicantName: "Reviewed Applicant",
      checksums: [sharedChecksum],
    });
    const earlier = await prisma.museApplication.create({
      data: {
        userId: applicant.id,
        method: MuseApplicationMethod.OUTFIT_PHOTOS,
        status: MuseApplicationStatus.WITHDRAWN,
        introduction: "Earlier introduction that is long enough to pass.",
        whyMuse: "Earlier reason that is long enough to pass validation.",
        styleInterests: ["minimal"],
        termsVersion: MUSE_TERMS_VERSION,
        termsAcceptedAt: new Date(),
        consentAccuracyAt: new Date(),
        consentContentRightsAt: new Date(),
        consentReviewProcessingAt: new Date(),
        submittedAt: subDays(new Date(), 40),
      },
    });
    await prisma.museApplicationEvent.create({
      data: {
        applicationId: application.id,
        actorId: applicant.id,
        fromStatus: null,
        toStatus: MuseApplicationStatus.PENDING_REVIEW,
      },
    });
    await prisma.museApplicationNote.createMany({
      data: [
        { applicationId: application.id, authorId: staff.id, body: "First note" },
        {
          applicationId: application.id,
          authorId: staff.id,
          body: "Second note",
          createdAt: new Date(Date.now() + millisecondsInDay),
        },
      ],
    });

    const response = await request(testApp)
      .get(`${APPLICATIONS_PATH}/${application.id}`)
      .set("Authorization", header);

    expect(response.status).toBe(200);
    const detail = response.body.data;
    expect(detail.applicant).toMatchObject({
      id: applicant.id,
      name: "Reviewed Applicant",
      email: applicant.email,
      emailVerified: false,
    });
    expect(detail.consents.termsVersion).toBe(MUSE_TERMS_VERSION);
    expect(detail.images).toHaveLength(1);
    expect(detail.events).toHaveLength(1);
    expect(detail.events[0].actor).toMatchObject({ id: applicant.id });
    expect(detail.notes.map((note: { body: string }) => note.body)).toEqual([
      "Second note",
      "First note",
    ]);
    expect(detail.previousApplications.map((previous: { id: string }) => previous.id)).toEqual([
      earlier.id,
    ]);
    expect(detail.reusedPhotos).toHaveLength(1);
    expect(detail.reusedPhotos[0].otherApplications).toEqual([
      {
        id: original.application.id,
        applicantName: "Original Owner",
        status: MuseApplicationStatus.PENDING_REVIEW,
      },
    ]);
  });

  it("returns 404 for an application that does not exist", async () => {
    const { header } = await createStaff();

    const response = await request(testApp)
      .get(`${APPLICATIONS_PATH}/${randomUUID()}`)
      .set("Authorization", header);

    expect(response.status).toBe(404);
  });
});

describe("POST /api/muse-applications/:id/start-review", () => {
  it("moves a pending application under review and records the event", async () => {
    const { staff, header } = await createStaff();
    const { application } = await seedApplication();

    const response = await post(`${APPLICATIONS_PATH}/${application.id}/start-review`, header);

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe(MuseApplicationStatus.UNDER_REVIEW);
    const events = await prisma.museApplicationEvent.findMany({
      where: { applicationId: application.id },
    });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      actorId: staff.id,
      fromStatus: MuseApplicationStatus.PENDING_REVIEW,
      toStatus: MuseApplicationStatus.UNDER_REVIEW,
    });
  });

  it("refuses an application that is already under review", async () => {
    const { header } = await createStaff();
    const { application } = await seedApplication({ status: MuseApplicationStatus.UNDER_REVIEW });

    const response = await post(`${APPLICATIONS_PATH}/${application.id}/start-review`, header);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("INVALID_STATUS_TRANSITION");
  });

  it("refuses an application that was already decided", async () => {
    const { header } = await createStaff();
    const { application } = await seedApplication({ status: MuseApplicationStatus.APPROVED });

    const response = await post(`${APPLICATIONS_PATH}/${application.id}/start-review`, header);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("APPLICATION_ALREADY_DECIDED");
  });

  it("returns 404 for an application that does not exist", async () => {
    const { header } = await createStaff();

    const response = await post(`${APPLICATIONS_PATH}/${randomUUID()}/start-review`, header);

    expect(response.status).toBe(404);
  });
});

describe("POST /api/muse-applications/:id/approve", () => {
  it("approves, flips the applicant to a muse and announces it", async () => {
    const { staff, header } = await createStaff();
    const { applicant, application } = await seedApplication({
      status: MuseApplicationStatus.UNDER_REVIEW,
    });
    const publishSpy = vi.spyOn(eventBus, "publish");

    const response = await post(`${APPLICATIONS_PATH}/${application.id}/approve`, header);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      status: MuseApplicationStatus.APPROVED,
      decidedBy: { id: staff.id },
    });
    const storedUser = await prisma.user.findUniqueOrThrow({ where: { id: applicant.id } });
    expect(storedUser).toMatchObject({ isCreator: true, creatorStatus: CreatorStatus.APPROVED });
    expect(storedUser.creatorApprovedAt).toBeInstanceOf(Date);
    const events = await prisma.museApplicationEvent.findMany({
      where: { applicationId: application.id },
    });
    expect(events[0]).toMatchObject({
      actorId: staff.id,
      fromStatus: MuseApplicationStatus.UNDER_REVIEW,
      toStatus: MuseApplicationStatus.APPROVED,
    });
    expect(publishSpy).toHaveBeenCalledWith(DomainEvents.CREATOR_APPROVED, {
      userId: applicant.id,
    });
    publishSpy.mockRestore();
  });

  it("refuses to approve an application that was already decided", async () => {
    const { header } = await createStaff();
    const { application } = await seedApplication({ status: MuseApplicationStatus.REJECTED });

    const response = await post(`${APPLICATIONS_PATH}/${application.id}/approve`, header);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("APPLICATION_ALREADY_DECIDED");
  });

  it("lets only one of two simultaneous approvals through", async () => {
    const { header } = await createStaff();
    const { application } = await seedApplication();

    const responses = await Promise.all([
      post(`${APPLICATIONS_PATH}/${application.id}/approve`, header),
      post(`${APPLICATIONS_PATH}/${application.id}/approve`, header),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    const events = await prisma.museApplicationEvent.findMany({
      where: { applicationId: application.id },
    });
    expect(events).toHaveLength(1);
  });

  it("refuses an applicant whose account is not a shopper account and rolls back", async () => {
    const { header } = await createStaff();
    const { applicant, application } = await seedApplication({ applicantRole: UserRole.ADMIN });

    const response = await post(`${APPLICATIONS_PATH}/${application.id}/approve`, header);

    expect(response.status).toBe(403);
    const storedApplication = await prisma.museApplication.findUniqueOrThrow({
      where: { id: application.id },
    });
    const storedUser = await prisma.user.findUniqueOrThrow({ where: { id: applicant.id } });
    expect(storedApplication.status).toBe(MuseApplicationStatus.PENDING_REVIEW);
    expect(storedUser.isCreator).toBe(false);
  });
});

describe("POST /api/muse-applications/:id/reject", () => {
  it("rejects with a reason, starts the cooldown and blocks an immediate reapply", async () => {
    const { header } = await createStaff();
    const { applicant, application } = await seedApplication();

    const response = await post(`${APPLICATIONS_PATH}/${application.id}/reject`, header, {
      reason: REVIEW_MESSAGE,
    });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      status: MuseApplicationStatus.REJECTED,
      decisionReason: REVIEW_MESSAGE,
    });
    const cooldownDays =
      (new Date(response.body.data.reapplyAllowedAt).getTime() -
        new Date(response.body.data.decidedAt).getTime()) /
      millisecondsInDay;
    expect(Math.abs(cooldownDays - MUSE_REAPPLY_COOLDOWN_DAYS)).toBeLessThan(
      DAYS_IN_COOLDOWN_TOLERANCE,
    );
    const storedUser = await prisma.user.findUniqueOrThrow({ where: { id: applicant.id } });
    expect(storedUser.creatorStatus).toBe(CreatorStatus.REJECTED);

    const reapply = await post(
      APPLICATIONS_PATH,
      authHeaderFor(applicant.id),
      socialProfileSubmission(),
    );
    expect(reapply.status).toBe(409);
    expect(reapply.body.code).toBe("REAPPLY_COOLDOWN");
  });

  it("records the reason on the event and can reject an application waiting on the applicant", async () => {
    const { header } = await createStaff();
    const { application } = await seedApplication({
      status: MuseApplicationStatus.MORE_INFO_REQUIRED,
    });

    const response = await post(`${APPLICATIONS_PATH}/${application.id}/reject`, header, {
      reason: REVIEW_MESSAGE,
    });

    expect(response.status).toBe(200);
    const events = await prisma.museApplicationEvent.findMany({
      where: { applicationId: application.id },
    });
    expect(events[0]).toMatchObject({
      fromStatus: MuseApplicationStatus.MORE_INFO_REQUIRED,
      toStatus: MuseApplicationStatus.REJECTED,
      note: REVIEW_MESSAGE,
    });
  });

  it("requires a reason of at least the minimum length", async () => {
    const { header } = await createStaff();
    const { application } = await seedApplication();

    const response = await post(`${APPLICATIONS_PATH}/${application.id}/reject`, header, {
      reason: "no",
    });

    expect(response.status).toBe(422);
  });

  it("refuses to reject an approved application", async () => {
    const { header } = await createStaff();
    const { application } = await seedApplication({ status: MuseApplicationStatus.APPROVED });

    const response = await post(`${APPLICATIONS_PATH}/${application.id}/reject`, header, {
      reason: REVIEW_MESSAGE,
    });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("APPLICATION_ALREADY_DECIDED");
  });
});

describe("POST /api/muse-applications/:id/request-info", () => {
  it("asks for more information, keeps the user pending and notifies the applicant", async () => {
    const { header } = await createStaff();
    const { applicant, application } = await seedApplication();
    const publishSpy = vi.spyOn(eventBus, "publish");

    const response = await post(`${APPLICATIONS_PATH}/${application.id}/request-info`, header, {
      message: REVIEW_MESSAGE,
    });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      status: MuseApplicationStatus.MORE_INFO_REQUIRED,
      moreInfoRequest: REVIEW_MESSAGE,
    });
    const storedUser = await prisma.user.findUniqueOrThrow({ where: { id: applicant.id } });
    expect(storedUser.creatorStatus).toBe(CreatorStatus.PENDING);
    expect(publishSpy).toHaveBeenCalledWith(DomainEvents.MUSE_APPLICATION_MORE_INFO_REQUESTED, {
      userId: applicant.id,
      applicationId: application.id,
    });
    publishSpy.mockRestore();
  });

  it("returns the application to review once the applicant answers", async () => {
    const { header } = await createStaff();
    const { applicant, application } = await seedApplication();
    await post(`${APPLICATIONS_PATH}/${application.id}/request-info`, header, {
      message: REVIEW_MESSAGE,
    });

    const response = await request(testApp)
      .patch(MY_APPLICATION_PATH)
      .set("Authorization", authHeaderFor(applicant.id))
      .send({ introduction: "Here is a longer introduction with the extra detail you asked for." });

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe(MuseApplicationStatus.PENDING_REVIEW);
  });

  it("refuses an application that is already waiting on the applicant", async () => {
    const { header } = await createStaff();
    const { application } = await seedApplication({
      status: MuseApplicationStatus.MORE_INFO_REQUIRED,
    });

    const response = await post(`${APPLICATIONS_PATH}/${application.id}/request-info`, header, {
      message: REVIEW_MESSAGE,
    });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("INVALID_STATUS_TRANSITION");
  });

  it("requires a message of at least the minimum length", async () => {
    const { header } = await createStaff();
    const { application } = await seedApplication();

    const response = await post(`${APPLICATIONS_PATH}/${application.id}/request-info`, header, {
      message: "short",
    });

    expect(response.status).toBe(422);
  });
});

describe("POST /api/muse-applications/:id/reopen", () => {
  it("reopens a recent rejection and clears the decision", async () => {
    const { header } = await createStaff();
    const { applicant, application } = await seedApplication({
      status: MuseApplicationStatus.REJECTED,
      decidedAt: subDays(new Date(), STILL_REOPENABLE_DAYS),
    });
    await prisma.museApplication.update({
      where: { id: application.id },
      data: { decisionReason: REVIEW_MESSAGE, reapplyAllowedAt: new Date(Date.now() + 1000) },
    });

    const response = await post(`${APPLICATIONS_PATH}/${application.id}/reopen`, header);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      status: MuseApplicationStatus.UNDER_REVIEW,
      decidedAt: null,
      decisionReason: null,
      reapplyAllowedAt: null,
      decidedBy: null,
    });
    const storedUser = await prisma.user.findUniqueOrThrow({ where: { id: applicant.id } });
    expect(storedUser.creatorStatus).toBe(CreatorStatus.PENDING);
  });

  it("refuses once the reopen window has passed", async () => {
    const { header } = await createStaff();
    const { application } = await seedApplication({
      status: MuseApplicationStatus.REJECTED,
      decidedAt: subDays(new Date(), TOO_LATE_TO_REOPEN_DAYS),
    });

    const response = await post(`${APPLICATIONS_PATH}/${application.id}/reopen`, header);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("REOPEN_WINDOW_CLOSED");
  });

  it("refuses when the applicant already has another application in review", async () => {
    const { header } = await createStaff();
    const { applicant, application } = await seedApplication({
      status: MuseApplicationStatus.REJECTED,
      decidedAt: subDays(new Date(), STILL_REOPENABLE_DAYS),
    });
    const now = new Date();
    await prisma.museApplication.create({
      data: {
        userId: applicant.id,
        method: MuseApplicationMethod.OUTFIT_PHOTOS,
        status: MuseApplicationStatus.PENDING_REVIEW,
        introduction: "Second introduction that is long enough to pass.",
        whyMuse: "Second reason that is long enough to pass validation.",
        styleInterests: ["minimal"],
        termsVersion: MUSE_TERMS_VERSION,
        termsAcceptedAt: now,
        consentAccuracyAt: now,
        consentContentRightsAt: now,
        consentReviewProcessingAt: now,
        submittedAt: now,
      },
    });

    const response = await post(`${APPLICATIONS_PATH}/${application.id}/reopen`, header);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("REOPEN_BLOCKED");
    const storedApplication = await prisma.museApplication.findUniqueOrThrow({
      where: { id: application.id },
    });
    expect(storedApplication.status).toBe(MuseApplicationStatus.REJECTED);
  });

  it("refuses when the applicant is already a muse", async () => {
    const { header } = await createStaff();
    const { applicant, application } = await seedApplication({
      status: MuseApplicationStatus.REJECTED,
      decidedAt: subDays(new Date(), STILL_REOPENABLE_DAYS),
    });
    await prisma.user.update({
      where: { id: applicant.id },
      data: { isCreator: true, creatorStatus: CreatorStatus.APPROVED },
    });

    const response = await post(`${APPLICATIONS_PATH}/${application.id}/reopen`, header);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("ALREADY_A_MUSE");
  });

  it("refuses an application that was not rejected", async () => {
    const { header } = await createStaff();
    const { application } = await seedApplication({ status: MuseApplicationStatus.UNDER_REVIEW });

    const response = await post(`${APPLICATIONS_PATH}/${application.id}/reopen`, header);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("INVALID_STATUS_TRANSITION");
  });
});

describe("POST /api/muse-applications/:id/notes", () => {
  it("stores an internal note and never shows it to the applicant", async () => {
    const { staff, header } = await createStaff();
    const { applicant, application } = await seedApplication();

    const response = await post(`${APPLICATIONS_PATH}/${application.id}/notes`, header, {
      body: "Looks genuine, check the second photo.",
    });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      body: "Looks genuine, check the second photo.",
      author: { id: staff.id },
    });

    const mine = await request(testApp)
      .get(MY_APPLICATION_PATH)
      .set("Authorization", authHeaderFor(applicant.id));
    expect(JSON.stringify(mine.body)).not.toContain("Looks genuine");
    expect(mine.body.data.application).not.toHaveProperty("notes");
  });

  it("rejects an empty note", async () => {
    const { header } = await createStaff();
    const { application } = await seedApplication();

    const response = await post(`${APPLICATIONS_PATH}/${application.id}/notes`, header, {
      body: "   ",
    });

    expect(response.status).toBe(422);
  });

  it("returns 404 for an application that does not exist", async () => {
    const { header } = await createStaff();

    const response = await post(`${APPLICATIONS_PATH}/${randomUUID()}/notes`, header, {
      body: "A note",
    });

    expect(response.status).toBe(404);
  });
});

describe("runMuseApplicationPhotoRetentionSweep", () => {
  it("removes the photos of old rejected and withdrawn applications and keeps everything else", async () => {
    const oldDecidedAt = subDays(new Date(), OLD_ENOUGH_FOR_PHOTO_RETENTION_DAYS);
    const oldRejected = await seedApplication({
      status: MuseApplicationStatus.REJECTED,
      decidedAt: oldDecidedAt,
      checksums: [uniqueChecksum(), uniqueChecksum()],
    });
    const oldWithdrawn = await seedApplication({
      status: MuseApplicationStatus.WITHDRAWN,
      updatedAt: oldDecidedAt,
      checksums: [uniqueChecksum()],
    });
    const recentRejected = await seedApplication({
      status: MuseApplicationStatus.REJECTED,
      decidedAt: subDays(new Date(), RECENT_DAYS),
      checksums: [uniqueChecksum()],
    });
    const oldApproved = await seedApplication({
      status: MuseApplicationStatus.APPROVED,
      decidedAt: oldDecidedAt,
      checksums: [uniqueChecksum()],
    });
    const [keptAsAvatar] = oldRejected.assets;
    await prisma.user.update({
      where: { id: oldRejected.applicant.id },
      data: { avatarImageAssetId: keptAsAvatar?.id ?? null },
    });

    await runMuseApplicationPhotoRetentionSweep();

    const remainingImageCount = (applicationId: string) =>
      prisma.museApplicationImage.count({ where: { applicationId } });
    expect(await remainingImageCount(oldRejected.application.id)).toBe(0);
    expect(await remainingImageCount(oldWithdrawn.application.id)).toBe(0);
    expect(await remainingImageCount(recentRejected.application.id)).toBe(1);
    expect(await remainingImageCount(oldApproved.application.id)).toBe(1);

    const assetStillExists = async (assetId: string | undefined) =>
      (await prisma.imageProcessingAsset.count({ where: { id: assetId ?? randomUUID() } })) > 0;
    const [, droppedRejectedAsset] = oldRejected.assets;
    expect(await assetStillExists(droppedRejectedAsset?.id)).toBe(false);
    expect(await assetStillExists(oldWithdrawn.assets[0]?.id)).toBe(false);
    expect(await assetStillExists(keptAsAvatar?.id)).toBe(true);
    expect(await assetStillExists(recentRejected.assets[0]?.id)).toBe(true);
    expect(await assetStillExists(oldApproved.assets[0]?.id)).toBe(true);
  });

  it("does nothing when no photo has passed the retention period", async () => {
    const recentRejected = await seedApplication({
      status: MuseApplicationStatus.REJECTED,
      decidedAt: subDays(new Date(), RECENT_DAYS),
      checksums: [uniqueChecksum()],
    });

    await runMuseApplicationPhotoRetentionSweep();

    expect(
      await prisma.museApplicationImage.count({
        where: { applicationId: recentRejected.application.id },
      }),
    ).toBe(1);
  });
});
