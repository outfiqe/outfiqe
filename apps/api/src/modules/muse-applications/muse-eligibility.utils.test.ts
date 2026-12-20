import { subDays } from "date-fns/subDays";
import { describe, expect, it } from "vitest";

import { CreatorStatus, UserRole } from "#generated/prisma/enums.js";

import type { MuseEligibilityMetrics } from "./muse-eligibility.schemas.js";
import {
  evaluateEligibility,
  type MuseEligibilityApplicant,
  type MuseEligibilityThresholds,
  NO_ACTIVITY_METRICS,
  readEligibilitySnapshot,
} from "./muse-eligibility.utils.js";

const NOW = new Date("2026-12-19T00:00:00.000Z");

const THRESHOLDS: MuseEligibilityThresholds = {
  minFollowers: 500,
  minQualifiedViews: 10_000,
  qualifiedViewsWindowDays: 30,
  minAccountAgeDays: 30,
  minActiveWeeks: 4,
  activeWeeksWindow: 8,
  cleanRecordDays: 90,
};

const qualifyingApplicant = (
  overrides: Partial<MuseEligibilityApplicant> = {},
): MuseEligibilityApplicant => ({
  role: UserRole.CUSTOMER,
  isCreator: false,
  creatorStatus: CreatorStatus.NONE,
  followerCount: THRESHOLDS.minFollowers,
  createdAt: subDays(NOW, THRESHOLDS.minAccountAgeDays),
  postingRestrictedUntil: null,
  ...overrides,
});

const qualifyingMetrics = (
  overrides: Partial<MuseEligibilityMetrics> = {},
): MuseEligibilityMetrics => ({
  qualifiedViewCount: 0,
  activeWeekCount: THRESHOLDS.minActiveWeeks,
  lastViolationAt: null,
  ...overrides,
});

const evaluate = (
  parts: {
    applicant?: MuseEligibilityApplicant;
    metrics?: MuseEligibilityMetrics;
    invite?: { expiresAt: Date } | null;
  } = {},
) =>
  evaluateEligibility({
    applicant: parts.applicant ?? qualifyingApplicant(),
    metrics: parts.metrics ?? qualifyingMetrics(),
    thresholds: THRESHOLDS,
    invite: parts.invite ?? null,
    now: NOW,
  });

describe("evaluateEligibility", () => {
  it("is eligible exactly at every threshold", () => {
    const eligibility = evaluate();

    expect(eligibility.isEligible).toBe(true);
    expect(eligibility.criteria.followers).toEqual({ current: 500, required: 500, met: true });
    expect(eligibility.criteria.accountAge).toMatchObject({ currentDays: 30, met: true });
    expect(eligibility.criteria.activeWeeks).toMatchObject({ current: 4, windowWeeks: 8 });
  });

  it("is not eligible one follower short when views are also short", () => {
    const eligibility = evaluate({ applicant: qualifyingApplicant({ followerCount: 499 }) });

    expect(eligibility.isEligible).toBe(false);
    expect(eligibility.audienceMet).toBe(false);
    expect(eligibility.criteria.followers.met).toBe(false);
  });

  it("accepts qualified views instead of followers, exactly at the threshold", () => {
    const eligibility = evaluate({
      applicant: qualifyingApplicant({ followerCount: 0 }),
      metrics: qualifyingMetrics({ qualifiedViewCount: THRESHOLDS.minQualifiedViews }),
    });

    expect(eligibility.audienceMet).toBe(true);
    expect(eligibility.isEligible).toBe(true);
  });

  it("is not eligible one qualified view short", () => {
    const eligibility = evaluate({
      applicant: qualifyingApplicant({ followerCount: 0 }),
      metrics: qualifyingMetrics({ qualifiedViewCount: THRESHOLDS.minQualifiedViews - 1 }),
    });

    expect(eligibility.criteria.qualifiedViews.met).toBe(false);
    expect(eligibility.isEligible).toBe(false);
  });

  it("is not eligible when the account is a day too young", () => {
    const eligibility = evaluate({
      applicant: qualifyingApplicant({
        createdAt: subDays(NOW, THRESHOLDS.minAccountAgeDays - 1),
      }),
    });

    expect(eligibility.criteria.accountAge).toMatchObject({ currentDays: 29, met: false });
    expect(eligibility.isEligible).toBe(false);
  });

  it("is not eligible one active week short", () => {
    const eligibility = evaluate({
      metrics: qualifyingMetrics({ activeWeekCount: THRESHOLDS.minActiveWeeks - 1 }),
    });

    expect(eligibility.criteria.activeWeeks.met).toBe(false);
    expect(eligibility.isEligible).toBe(false);
  });

  it("is not eligible while posting is restricted and reports when the restriction ends", () => {
    const restrictedUntil = new Date("2026-12-25T00:00:00.000Z");

    const eligibility = evaluate({
      applicant: qualifyingApplicant({ postingRestrictedUntil: restrictedUntil }),
    });

    expect(eligibility.isEligible).toBe(false);
    expect(eligibility.criteria.cleanRecord).toEqual({
      met: false,
      restrictedUntil: restrictedUntil.toISOString(),
      lastViolationAt: null,
    });
  });

  it("ignores a restriction that already ended", () => {
    const eligibility = evaluate({
      applicant: qualifyingApplicant({ postingRestrictedUntil: subDays(NOW, 1) }),
    });

    expect(eligibility.isEligible).toBe(true);
    expect(eligibility.criteria.cleanRecord.restrictedUntil).toBeNull();
  });

  it("is not eligible with an upheld violation inside the clean-record period", () => {
    const lastViolationAt = subDays(NOW, 10).toISOString();

    const eligibility = evaluate({ metrics: qualifyingMetrics({ lastViolationAt }) });

    expect(eligibility.isEligible).toBe(false);
    expect(eligibility.criteria.cleanRecord).toMatchObject({ met: false, lastViolationAt });
  });

  it("lets an invited member through the invitation without making them eligible", () => {
    const invitedMember = evaluate({
      applicant: qualifyingApplicant({ followerCount: 1 }),
      invite: { expiresAt: new Date("2027-01-10T00:00:00.000Z") },
    });

    expect(invitedMember.isEligible).toBe(false);
    expect(invitedMember.isInvited).toBe(true);
    expect(invitedMember.inviteExpiresAt).toBe("2027-01-10T00:00:00.000Z");
  });

  it("reports an approved muse as already a muse and not eligible", () => {
    const eligibility = evaluate({
      applicant: qualifyingApplicant({ isCreator: true, creatorStatus: CreatorStatus.APPROVED }),
      invite: { expiresAt: NOW },
    });

    expect(eligibility).toMatchObject({
      isAlreadyMuse: true,
      isEligible: false,
      isInvited: false,
    });
  });

  it("is never eligible for staff, brand or rider accounts", () => {
    const eligibility = evaluate({
      applicant: qualifyingApplicant({ role: UserRole.BRAND_OWNER }),
    });

    expect(eligibility.isEligible).toBe(false);
    expect(eligibility.isAlreadyMuse).toBe(false);
  });

  it("starts a brand-new member with nothing met", () => {
    const eligibility = evaluate({
      applicant: qualifyingApplicant({ followerCount: 0, createdAt: NOW }),
      metrics: NO_ACTIVITY_METRICS,
    });

    expect(eligibility.isEligible).toBe(false);
    expect(eligibility.criteria.accountAge.currentDays).toBe(0);
  });
});

describe("readEligibilitySnapshot", () => {
  it("returns null for an application submitted before eligibility was recorded", () => {
    expect(readEligibilitySnapshot("application-1", null)).toBeNull();
  });

  it("returns null for a stored value that is not a valid snapshot", () => {
    expect(readEligibilitySnapshot("application-1", { capturedAt: "yesterday" })).toBeNull();
  });

  it("returns a valid stored snapshot unchanged", () => {
    const snapshot = {
      capturedAt: NOW.toISOString(),
      eligibility: evaluate(),
      signals: {
        totalLooks: 12,
        looksHeldForReview: 1,
        looksSuppressed: 0,
        openReports: 2,
        upheldReports: 0,
        duplicateImageReports: 1,
        accountCreatedAt: subDays(NOW, 60).toISOString(),
        invite: null,
      },
    };

    expect(readEligibilitySnapshot("application-1", snapshot)).toEqual(snapshot);
  });
});
