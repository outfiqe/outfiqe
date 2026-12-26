import { MUSE_TERMS_VERSION } from "@outfiqe/utils";
import { addDays } from "date-fns/addDays";
import { subDays } from "date-fns/subDays";
import { beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";

import { prisma } from "#db/prisma.js";
import { DomainEvents, eventBus } from "#events/event-bus.js";
import { MuseApplicationMethod, MuseApplicationStatus, UserRole } from "#generated/prisma/enums.js";
import { platformSettingsService } from "#modules/platform-settings/platform-settings.service.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import {
  createCreator,
  createLook,
  createPlainUser,
  createUserWithRole,
} from "#test/integration/creator-look-fixtures.js";

import { runMuseEligibilityNotice } from "./muse-eligibility.notice.js";

vi.mock("#lib/email.utils.js", () => ({ sendEmail: vi.fn().mockResolvedValue(true) }));

const AUDIENCE_FOLLOWERS = 2;
const DAYS_BETWEEN_WEEKLY_LOOKS = 10;
const COOLDOWN_DAYS = 30;

const createEligibleMember = async (handle: string) => {
  const member = await createPlainUser("Eligible Member", handle);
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

const createApplication = (
  userId: string,
  status: MuseApplicationStatus,
  reapplyAllowedAt?: Date,
) => {
  const now = new Date();
  return prisma.museApplication.create({
    data: {
      userId,
      method: MuseApplicationMethod.ON_PLATFORM,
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
      reapplyAllowedAt: reapplyAllowedAt ?? null,
    },
  });
};

const notifiedUserIds = (publishSpy: MockInstance<typeof eventBus.publish>): string[] =>
  publishSpy.mock.calls.flatMap(([eventName, eventPayload]) =>
    eventName === DomainEvents.MUSE_ELIGIBILITY_REACHED && "userId" in eventPayload
      ? [eventPayload.userId]
      : [],
  );

const readNotifiedAt = async (userId: string) =>
  (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).museEligibilityNotifiedAt;

describe("runMuseEligibilityNotice", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    platformSettingsService.invalidate();
    const { userId: staffId } = await createAdminSession();
    await platformSettingsService.update(
      "muse.eligibility.minFollowers",
      AUDIENCE_FOLLOWERS,
      staffId,
    );
    await platformSettingsService.update("muse.eligibility.minAccountAgeDays", 0, staffId);
    await platformSettingsService.update("muse.eligibility.minActiveWeeks", 2, staffId);
  });

  it("notifies an eligible member once and not again on the next run", async () => {
    const member = await createEligibleMember("notice-eligible");
    const publishSpy = vi.spyOn(eventBus, "publish");

    await runMuseEligibilityNotice();
    await runMuseEligibilityNotice();

    expect(notifiedUserIds(publishSpy).filter((userId) => userId === member.id)).toHaveLength(1);
    expect(await readNotifiedAt(member.id)).not.toBeNull();
  });

  it("skips members who do not meet the requirements yet", async () => {
    const quietMember = await createPlainUser("Quiet Member", "notice-quiet");
    const publishSpy = vi.spyOn(eventBus, "publish");

    await runMuseEligibilityNotice();

    expect(notifiedUserIds(publishSpy)).not.toContain(quietMember.id);
    expect(await readNotifiedAt(quietMember.id)).toBeNull();
  });

  it("skips approved muses, applicants under review and members in a reapply cooldown", async () => {
    const approvedMuse = await createCreator("Approved Muse", "notice-muse");
    const applicant = await createEligibleMember("notice-applicant");
    await createApplication(applicant.id, MuseApplicationStatus.PENDING_REVIEW);
    const coolingDown = await createEligibleMember("notice-cooldown");
    await createApplication(
      coolingDown.id,
      MuseApplicationStatus.REJECTED,
      addDays(new Date(), COOLDOWN_DAYS),
    );
    const publishSpy = vi.spyOn(eventBus, "publish");

    await runMuseEligibilityNotice();

    const notifiedIds = notifiedUserIds(publishSpy);
    expect(notifiedIds).not.toContain(approvedMuse.id);
    expect(notifiedIds).not.toContain(applicant.id);
    expect(notifiedIds).not.toContain(coolingDown.id);
  });

  it("skips staff accounts even with a large audience", async () => {
    const rider = await createUserWithRole("Rider", "notice-rider", UserRole.RIDER);
    await prisma.user.update({
      where: { id: rider.id },
      data: { followerCount: AUDIENCE_FOLLOWERS },
    });
    const publishSpy = vi.spyOn(eventBus, "publish");

    await runMuseEligibilityNotice();

    expect(notifiedUserIds(publishSpy)).not.toContain(rider.id);
  });

  it("never notifies a member whose one-time notice was already claimed", async () => {
    const member = await createEligibleMember("notice-claimed");
    await prisma.user.update({
      where: { id: member.id },
      data: { museEligibilityNotifiedAt: new Date() },
    });
    const publishSpy = vi.spyOn(eventBus, "publish");

    await runMuseEligibilityNotice();

    expect(notifiedUserIds(publishSpy)).not.toContain(member.id);
  });
});
