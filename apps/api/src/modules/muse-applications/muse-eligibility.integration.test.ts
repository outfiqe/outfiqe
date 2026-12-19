import { randomUUID } from "node:crypto";

import { MUSE_TERMS_VERSION } from "@outfiqe/utils";
import { millisecondsInDay } from "date-fns/constants";
import { subDays } from "date-fns/subDays";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import {
  AccountStatus,
  ContentReportReason,
  ContentReportSource,
  ContentReportStatus,
  ContentReportTarget,
  LookDiscoveryStatus,
  ModerationDecidedBy,
  ModerationDecision,
  MuseApplicationMethod,
  MuseSocialPlatform,
  UserRole,
} from "#generated/prisma/enums.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import type { PlatformSettingKey } from "#modules/platform-settings/platform-settings.registry.js";
import { platformSettingsService } from "#modules/platform-settings/platform-settings.service.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import {
  authHeaderFor,
  createCreator,
  createLook,
  createPlainUser,
  createUserWithRole,
} from "#test/integration/creator-look-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const APPLICATIONS_PATH = "/api/muse-applications";
const ELIGIBILITY_PATH = `${APPLICATIONS_PATH}/eligibility`;
const INVITES_PATH = `${APPLICATIONS_PATH}/invites`;
const UNKNOWN_ID = "00000000-0000-4000-8000-000000000001";

const AUDIENCE_FOLLOWERS = 2;
const AUDIENCE_VIEWS = 3;
const ACTIVE_WEEKS_REQUIRED = 2;
const DAYS_BETWEEN_WEEKLY_LOOKS = 10;
const INVITE_VALIDITY_DAYS = 30;

type SettingOverride = readonly [PlatformSettingKey, number];

const LOW_THRESHOLDS: readonly SettingOverride[] = [
  ["muse.eligibility.minFollowers", AUDIENCE_FOLLOWERS],
  ["muse.eligibility.minQualifiedViews", AUDIENCE_VIEWS],
  ["muse.eligibility.minAccountAgeDays", 0],
  ["muse.eligibility.minActiveWeeks", ACTIVE_WEEKS_REQUIRED],
];

beforeEach(() => {
  platformSettingsService.invalidate();
});

const applyThresholds = async (staffId: string, overrides: readonly SettingOverride[]) => {
  for (const [key, value] of overrides) {
    await platformSettingsService.update(key, value, staffId);
  }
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

const onPlatformBody = (overrides: Record<string, unknown> = {}) => ({
  method: MuseApplicationMethod.ON_PLATFORM,
  ...sharedFields(),
  ...overrides,
});

const socialProfileBody = () => ({
  method: MuseApplicationMethod.SOCIAL_PROFILE,
  socialPlatform: MuseSocialPlatform.INSTAGRAM,
  socialProfile: `@muse.${randomUUID().slice(0, 8)}`,
  profileIsPublic: true,
  profileHasFashionContent: true,
  ownsProfile: true,
  ...sharedFields(),
});

const submitAs = (userId: string, body: Record<string, unknown>) =>
  request(testApp).post(APPLICATIONS_PATH).set("Authorization", authHeaderFor(userId)).send(body);

const readEligibilityAs = (userId: string) =>
  request(testApp).get(ELIGIBILITY_PATH).set("Authorization", authHeaderFor(userId));

const addView = (lookId: string, viewerId: string | null, createdAt = new Date()) =>
  prisma.creatorLookView.create({
    data: { creatorLookId: lookId, viewerId, sessionId: randomUUID(), createdAt },
  });

const createViewers = (count: number) =>
  Promise.all(
    Array.from({ length: count }, (_, index) =>
      createPlainUser(`Viewer ${index}`, `eligibility-viewer-${index}`),
    ),
  );

const recordUpheldViolation = async (authorId: string) => {
  const violatingLook = await createLook(authorId, "removed look");
  const report = await prisma.contentReport.create({
    data: {
      targetType: ContentReportTarget.CREATOR_LOOK,
      targetId: violatingLook.id,
      reason: ContentReportReason.SPAM,
      status: ContentReportStatus.ACTIONED,
    },
  });
  await prisma.moderationRecord.create({
    data: {
      reportId: report.id,
      targetType: ContentReportTarget.CREATOR_LOOK,
      targetId: violatingLook.id,
      reportReason: ContentReportReason.SPAM,
      reportedAt: subDays(new Date(), 6),
      decision: ModerationDecision.REMOVE_CONTENT,
      decidedAt: subDays(new Date(), 5),
      decidedBy: ModerationDecidedBy.MODERATOR,
    },
  });
};

const createActiveMember = async () => {
  const member = await createPlainUser("Active Member", "active-member");
  await createLook(member.id, "first look");
  const earlierLook = await createLook(member.id, "earlier look");
  await prisma.creatorLook.update({
    where: { id: earlierLook.id },
    data: { createdAt: subDays(new Date(), DAYS_BETWEEN_WEEKLY_LOOKS) },
  });
  await prisma.user.update({
    where: { id: member.id },
    data: { followerCount: AUDIENCE_FOLLOWERS },
  });
  return member;
};

describe("GET /api/muse-applications/eligibility", () => {
  it("requires authentication", async () => {
    const response = await request(testApp).get(ELIGIBILITY_PATH);

    expect(response.status).toBe(401);
  });

  it("shows a new member with nothing met", async () => {
    const member = await createPlainUser("Brand New", "brand-new");

    const response = await readEligibilityAs(member.id);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      isEligible: false,
      isInvited: false,
      isAlreadyMuse: false,
      audienceMet: false,
      criteria: {
        followers: { current: 0, required: 500, met: false },
        qualifiedViews: { current: 0, required: 10_000, windowDays: 30, met: false },
        activeWeeks: { current: 0, required: 4, windowWeeks: 8, met: false },
        cleanRecord: { met: true, restrictedUntil: null, lastViolationAt: null },
      },
    });
  });

  it("counts each viewer once per look and skips self views, anonymous views, inactive viewers, deleted looks and views outside the window", async () => {
    const author = await createPlainUser("Looked At", "looked-at");
    const [firstViewer, secondViewer, suspendedViewer] = await createViewers(3);
    if (!firstViewer || !secondViewer || !suspendedViewer) throw new Error("viewers missing");
    await prisma.user.update({
      where: { id: suspendedViewer.id },
      data: { accountStatus: AccountStatus.SUSPENDED },
    });
    const look = await createLook(author.id, "counted look");
    const otherLook = await createLook(author.id, "other counted look");
    const deletedLook = await createLook(author.id, "deleted look");
    await prisma.creatorLook.update({
      where: { id: deletedLook.id },
      data: { deletedAt: new Date() },
    });

    await addView(look.id, firstViewer.id);
    await addView(look.id, firstViewer.id);
    await addView(look.id, secondViewer.id);
    await addView(otherLook.id, firstViewer.id);
    await addView(look.id, author.id);
    await addView(look.id, null);
    await addView(look.id, suspendedViewer.id);
    await addView(deletedLook.id, secondViewer.id);
    await addView(look.id, secondViewer.id, subDays(new Date(), 31));

    const response = await readEligibilityAs(author.id);

    expect(response.body.data.criteria.qualifiedViews.current).toBe(3);
  });

  it("counts a view exactly at the end of the window and ignores one just before it", async () => {
    const author = await createPlainUser("Window Author", "window-author");
    const [recentViewer, staleViewer] = await createViewers(2);
    if (!recentViewer || !staleViewer) throw new Error("viewers missing");
    const look = await createLook(author.id, "window look");
    const justInsideWindow = new Date(Date.now() - 30 * millisecondsInDay + 60_000);
    const justOutsideWindow = new Date(Date.now() - 30 * millisecondsInDay - 60_000);

    await addView(look.id, recentViewer.id, justInsideWindow);
    await addView(look.id, staleViewer.id, justOutsideWindow);

    const response = await readEligibilityAs(author.id);

    expect(response.body.data.criteria.qualifiedViews.current).toBe(1);
  });

  it("counts distinct weeks with a look, ignoring deleted looks and looks outside the window", async () => {
    const member = await createPlainUser("Weekly Poster", "weekly-poster");
    const daysAgo = [0, 1, 10, 20, 40, 120];
    for (const days of daysAgo) {
      const look = await createLook(member.id, `look ${days} days ago`);
      await prisma.creatorLook.update({
        where: { id: look.id },
        data: { createdAt: subDays(new Date(), days) },
      });
    }
    const deletedLook = await createLook(member.id, "deleted recent look");
    await prisma.creatorLook.update({
      where: { id: deletedLook.id },
      data: { deletedAt: new Date(), createdAt: subDays(new Date(), 30) },
    });

    const response = await readEligibilityAs(member.id);

    const { current } = response.body.data.criteria.activeWeeks;
    expect(current).toBeGreaterThanOrEqual(4);
    expect(current).toBeLessThanOrEqual(5);
  });

  it("is not clean while posting is restricted or after an upheld violation", async () => {
    const restricted = await createPlainUser("Restricted", "restricted");
    await prisma.user.update({
      where: { id: restricted.id },
      data: { postingRestrictedUntil: new Date(Date.now() + millisecondsInDay) },
    });
    const violator = await createPlainUser("Violator", "violator");
    await recordUpheldViolation(violator.id);

    const restrictedResponse = await readEligibilityAs(restricted.id);
    const violatorResponse = await readEligibilityAs(violator.id);

    expect(restrictedResponse.body.data.criteria.cleanRecord.met).toBe(false);
    expect(restrictedResponse.body.data.criteria.cleanRecord.restrictedUntil).not.toBeNull();
    expect(violatorResponse.body.data.criteria.cleanRecord.met).toBe(false);
    expect(violatorResponse.body.data.criteria.cleanRecord.lastViolationAt).not.toBeNull();
  });

  it("reports an approved muse as already a muse", async () => {
    const muse = await createCreator("Approved Muse", "approved-muse");

    const response = await readEligibilityAs(muse.id);

    expect(response.body.data).toMatchObject({ isAlreadyMuse: true, isEligible: false });
  });

  it("applies a threshold override from platform settings", async () => {
    const { userId: staffId } = await createAdminSession();
    const member = await createPlainUser("Threshold Member", "threshold-member");
    await prisma.user.update({ where: { id: member.id }, data: { followerCount: 2 } });
    const beforeOverride = await readEligibilityAs(member.id);

    await applyThresholds(staffId, [["muse.eligibility.minFollowers", 2]]);
    const afterOverride = await readEligibilityAs(member.id);

    expect(beforeOverride.body.data.criteria.followers).toMatchObject({
      required: 500,
      met: false,
    });
    expect(afterOverride.body.data.criteria.followers).toMatchObject({ required: 2, met: true });
    expect(afterOverride.body.data.audienceMet).toBe(true);
  });

  it("turns eligible once every requirement is met", async () => {
    const { userId: staffId } = await createAdminSession();
    await applyThresholds(staffId, LOW_THRESHOLDS);
    const member = await createActiveMember();

    const response = await readEligibilityAs(member.id);

    expect(response.body.data.isEligible).toBe(true);
  });
});

describe("submitting a muse application", () => {
  it("refuses a member who is neither eligible nor invited", async () => {
    const member = await createPlainUser("Not Ready", "not-ready");

    const response = await submitAs(member.id, socialProfileBody());

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("MUSE_NOT_ELIGIBLE");
    expect(await prisma.museApplication.count({ where: { userId: member.id } })).toBe(0);
  });

  it("lets an eligible member apply on the platform without photos and freezes a snapshot for staff", async () => {
    const { userId: staffId, authHeader: staffHeader } = await createAdminSession();
    await applyThresholds(staffId, LOW_THRESHOLDS);
    const member = await createActiveMember();
    await createLook(member.id, "held look", LookDiscoveryStatus.HELD_REVIEW);

    const response = await submitAs(member.id, onPlatformBody());

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      method: MuseApplicationMethod.ON_PLATFORM,
      socialPlatform: null,
      images: [],
    });
    const detail = await request(testApp)
      .get(`${APPLICATIONS_PATH}/${response.body.data.id}`)
      .set("Authorization", staffHeader);
    expect(detail.status).toBe(200);
    expect(detail.body.data.eligibilitySnapshot).toMatchObject({
      eligibility: { isEligible: true, isInvited: false },
      signals: {
        totalLooks: 3,
        looksHeldForReview: 1,
        openReports: 0,
        duplicateImageReports: 0,
        invite: null,
      },
    });
  });

  it("accepts a social profile as optional supporting info on the platform method", async () => {
    const { userId: staffId } = await createAdminSession();
    await applyThresholds(staffId, LOW_THRESHOLDS);
    const member = await createActiveMember();

    const response = await submitAs(
      member.id,
      onPlatformBody({
        socialPlatform: MuseSocialPlatform.INSTAGRAM,
        socialProfile: `@supporting.${randomUUID().slice(0, 8)}`,
        profileIsPublic: true,
        profileHasFashionContent: true,
        ownsProfile: true,
      }),
    );

    expect(response.status).toBe(201);
    expect(response.body.data.socialPlatform).toBe(MuseSocialPlatform.INSTAGRAM);
  });

  it("lets an invited member apply with a social profile, consumes the invite and records who invited them", async () => {
    const { userId: staffId, authHeader: staffHeader } = await createAdminSession();
    const member = await createPlainUser("Invited Member", "invited-member");
    const invite = await request(testApp)
      .post(INVITES_PATH)
      .set("Authorization", staffHeader)
      .send({ userId: member.id, note: "Loved your autumn looks" });

    const response = await submitAs(member.id, socialProfileBody());

    expect(response.status).toBe(201);
    const storedInvite = await prisma.museApplicationInvite.findUniqueOrThrow({
      where: { id: invite.body.data.id },
    });
    expect(storedInvite.usedAt).not.toBeNull();
    const application = await prisma.museApplication.findUniqueOrThrow({
      where: { id: response.body.data.id },
    });
    expect(application.eligibilitySnapshot).toMatchObject({
      eligibility: { isEligible: false, isInvited: true },
      signals: { invite: { invitedBy: { id: staffId }, note: "Loved your autumn looks" } },
    });
  });

  it("does not let an invited-only member use the on-platform method", async () => {
    const { authHeader: staffHeader } = await createAdminSession();
    const member = await createPlainUser("Invited Only", "invited-only");
    await request(testApp)
      .post(INVITES_PATH)
      .set("Authorization", staffHeader)
      .send({ userId: member.id });

    const response = await submitAs(member.id, onPlatformBody());

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("MUSE_NOT_ELIGIBLE");
  });

  it("refuses a member whose invitation expired", async () => {
    const member = await createPlainUser("Expired Invite", "expired-invite");
    await prisma.museApplicationInvite.create({
      data: { userId: member.id, expiresAt: subDays(new Date(), 1) },
    });

    const response = await submitAs(member.id, socialProfileBody());

    expect(response.status).toBe(403);
  });

  it("refuses an eligible member who lost the requirement since the cached check", async () => {
    const { userId: staffId } = await createAdminSession();
    await applyThresholds(staffId, LOW_THRESHOLDS);
    const member = await createActiveMember();
    await readEligibilityAs(member.id);
    await recordUpheldViolation(member.id);

    const response = await submitAs(member.id, onPlatformBody());

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("MUSE_NOT_ELIGIBLE");
  });
});

describe("muse application invites", () => {
  it("requires staff permission", async () => {
    const member = await createPlainUser("Plain Caller", "plain-caller");

    const anonymous = await request(testApp).post(INVITES_PATH).send({ userId: member.id });
    const asMember = await request(testApp)
      .post(INVITES_PATH)
      .set("Authorization", authHeaderFor(member.id))
      .send({ userId: member.id });
    const listAsMember = await request(testApp)
      .get(INVITES_PATH)
      .set("Authorization", authHeaderFor(member.id));

    expect(anonymous.status).toBe(401);
    expect(asMember.status).toBe(403);
    expect(listAsMember.status).toBe(403);
  });

  it("invites a member by handle, expiring in 30 days, and audits it", async () => {
    const { userId: staffId, authHeader } = await createAdminSession();
    const member = await createPlainUser("Handle Invitee", "handle-invitee");
    const inviteeHandle = `invitee_${randomUUID().slice(0, 8)}`;
    await prisma.user.update({ where: { id: member.id }, data: { handle: inviteeHandle } });

    const response = await request(testApp)
      .post(INVITES_PATH)
      .set("Authorization", authHeader)
      .send({ handle: `@${inviteeHandle}`, note: "  Great taste  " });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      status: "ACTIVE",
      note: "Great taste",
      invitee: { id: member.id },
      invitedBy: { id: staffId },
    });
    const invite = await prisma.museApplicationInvite.findUniqueOrThrow({
      where: { id: response.body.data.id },
    });
    const daysUntilExpiry =
      (invite.expiresAt.getTime() - invite.createdAt.getTime()) / millisecondsInDay;
    expect(Math.round(daysUntilExpiry)).toBe(INVITE_VALIDITY_DAYS);
    expect(
      await prisma.platformAuditLog.count({
        where: {
          actorUserId: staffId,
          action: PLATFORM_AUDIT_ACTION.MUSE_INVITE_CREATED,
          targetId: invite.id,
        },
      }),
    ).toBe(1);
  });

  it("allows only one active invitation per member, even when sent twice at once", async () => {
    const { authHeader } = await createAdminSession();
    const member = await createPlainUser("Double Invitee", "double-invitee");

    const responses = await Promise.all([
      request(testApp)
        .post(INVITES_PATH)
        .set("Authorization", authHeader)
        .send({ userId: member.id }),
      request(testApp)
        .post(INVITES_PATH)
        .set("Authorization", authHeader)
        .send({ userId: member.id }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(await prisma.museApplicationInvite.count({ where: { userId: member.id } })).toBe(1);
  });

  it("sends a fresh invitation once the earlier one expired", async () => {
    const { authHeader } = await createAdminSession();
    const member = await createPlainUser("Reinvited", "reinvited");
    await prisma.museApplicationInvite.create({
      data: { userId: member.id, expiresAt: subDays(new Date(), 1) },
    });

    const response = await request(testApp)
      .post(INVITES_PATH)
      .set("Authorization", authHeader)
      .send({ userId: member.id });

    expect(response.status).toBe(201);
  });

  it("refuses unknown members, non-shopper accounts, inactive accounts, existing muses and members with an application in review", async () => {
    const { authHeader } = await createAdminSession();
    const brandOwner = await createUserWithRole(
      "Brand Person",
      "brand-person",
      UserRole.BRAND_OWNER,
    );
    const suspended = await createPlainUser("Suspended Person", "suspended-person");
    await prisma.user.update({
      where: { id: suspended.id },
      data: { accountStatus: AccountStatus.SUSPENDED },
    });
    const muse = await createCreator("Existing Muse", "existing-muse");
    const applicant = await createPlainUser("In Review", "in-review");
    await prisma.museApplication.create({
      data: {
        userId: applicant.id,
        method: MuseApplicationMethod.OUTFIT_PHOTOS,
        introduction: "Seeded introduction that is long enough.",
        whyMuse: "Seeded reason that is long enough to pass.",
        styleInterests: ["minimal"],
        termsVersion: MUSE_TERMS_VERSION,
        termsAcceptedAt: new Date(),
        consentAccuracyAt: new Date(),
        consentContentRightsAt: new Date(),
        consentReviewProcessingAt: new Date(),
        submittedAt: new Date(),
      },
    });
    const invite = (userId: string) =>
      request(testApp).post(INVITES_PATH).set("Authorization", authHeader).send({ userId });

    const unknown = await invite(UNKNOWN_ID);
    const notShopper = await invite(brandOwner.id);
    const inactive = await invite(suspended.id);
    const alreadyMuse = await invite(muse.id);
    const inReview = await invite(applicant.id);

    expect(unknown.status).toBe(404);
    expect(notShopper.status).toBe(422);
    expect(inactive.status).toBe(422);
    expect(alreadyMuse.body.code).toBe("ALREADY_A_MUSE");
    expect(inReview.body.code).toBe("ACTIVE_APPLICATION_EXISTS");
  });

  it("refuses a body that names both or neither of userId and handle", async () => {
    const { authHeader } = await createAdminSession();

    const neither = await request(testApp)
      .post(INVITES_PATH)
      .set("Authorization", authHeader)
      .send({ note: "hello" });
    const both = await request(testApp)
      .post(INVITES_PATH)
      .set("Authorization", authHeader)
      .send({ userId: UNKNOWN_ID, handle: "someone" });

    expect(neither.status).toBe(422);
    expect(both.status).toBe(422);
  });

  it("withdraws an active invitation once, audits it, and refuses an unknown or finished one", async () => {
    const { userId: staffId, authHeader } = await createAdminSession();
    const member = await createPlainUser("Withdrawn Invitee", "withdrawn-invitee");
    const created = await request(testApp)
      .post(INVITES_PATH)
      .set("Authorization", authHeader)
      .send({ userId: member.id });
    const inviteId: string = created.body.data.id;

    const revoked = await request(testApp)
      .delete(`${INVITES_PATH}/${inviteId}`)
      .set("Authorization", authHeader);
    const revokedAgain = await request(testApp)
      .delete(`${INVITES_PATH}/${inviteId}`)
      .set("Authorization", authHeader);
    const unknown = await request(testApp)
      .delete(`${INVITES_PATH}/${UNKNOWN_ID}`)
      .set("Authorization", authHeader);
    const refusedSubmission = await submitAs(member.id, socialProfileBody());

    expect(revoked.status).toBe(200);
    expect(revoked.body.data.status).toBe("REVOKED");
    expect(revokedAgain.status).toBe(409);
    expect(unknown.status).toBe(404);
    expect(refusedSubmission.status).toBe(403);
    expect(
      await prisma.platformAuditLog.count({
        where: {
          actorUserId: staffId,
          action: PLATFORM_AUDIT_ACTION.MUSE_INVITE_REVOKED,
          targetId: inviteId,
        },
      }),
    ).toBe(1);
  });

  it("lists invitations newest first in pages and filters by status", async () => {
    const { authHeader } = await createAdminSession();
    const members = await createViewers(3);
    const [firstMember, secondMember, thirdMember] = members;
    if (!firstMember || !secondMember || !thirdMember) throw new Error("members missing");
    for (const member of members) {
      await request(testApp)
        .post(INVITES_PATH)
        .set("Authorization", authHeader)
        .send({ userId: member.id });
    }
    const secondInvite = await prisma.museApplicationInvite.findFirstOrThrow({
      where: { userId: secondMember.id },
    });
    await request(testApp)
      .delete(`${INVITES_PATH}/${secondInvite.id}`)
      .set("Authorization", authHeader);

    const firstPage = await request(testApp)
      .get(`${INVITES_PATH}?limit=2`)
      .set("Authorization", authHeader);
    const secondPage = await request(testApp)
      .get(`${INVITES_PATH}?limit=2&cursor=${firstPage.body.data.nextCursor}`)
      .set("Authorization", authHeader);
    const revokedOnly = await request(testApp)
      .get(`${INVITES_PATH}?status=REVOKED`)
      .set("Authorization", authHeader);

    expect(firstPage.body.data.invites).toHaveLength(2);
    expect(firstPage.body.data.nextCursor).not.toBeNull();
    expect(secondPage.body.data.invites).toHaveLength(1);
    expect(secondPage.body.data.nextCursor).toBeNull();
    expect(revokedOnly.body.data.invites.map((invite: { id: string }) => invite.id)).toEqual([
      secondInvite.id,
    ]);
  });
});

describe("duplicate-image and report signals on the snapshot", () => {
  it("counts open reports, upheld reports and duplicate-image system reports against the applicant", async () => {
    const { authHeader: staffHeader } = await createAdminSession();
    const member = await createPlainUser("Reported Member", "reported-member");
    const look = await createLook(member.id, "reported look", LookDiscoveryStatus.SUPPRESSED);
    const reportOn = (status: ContentReportStatus, source: ContentReportSource) =>
      prisma.contentReport.create({
        data: {
          targetType: ContentReportTarget.CREATOR_LOOK,
          targetId: look.id,
          reason: ContentReportReason.SPAM,
          status,
          source,
        },
      });
    await reportOn(ContentReportStatus.OPEN, ContentReportSource.USER);
    await reportOn(ContentReportStatus.ACTIONED, ContentReportSource.USER);
    await reportOn(ContentReportStatus.OPEN, ContentReportSource.SYSTEM_DUPLICATE_IMAGE);
    await request(testApp)
      .post(INVITES_PATH)
      .set("Authorization", staffHeader)
      .send({ userId: member.id });

    const response = await submitAs(member.id, socialProfileBody());

    const detail = await request(testApp)
      .get(`${APPLICATIONS_PATH}/${response.body.data.id}`)
      .set("Authorization", staffHeader);
    expect(detail.body.data.eligibilitySnapshot.signals).toMatchObject({
      totalLooks: 1,
      looksSuppressed: 1,
      openReports: 1,
      upheldReports: 1,
      duplicateImageReports: 1,
    });
  });
});
