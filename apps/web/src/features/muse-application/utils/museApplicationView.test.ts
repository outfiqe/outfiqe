import { describe, expect, it } from "vitest";

import type { MuseApplication, MyMuseApplicationState } from "../api/museApplicationSchemas";
import {
  MUSE_APPLICATION_METHOD,
  MUSE_APPLICATION_STATUS,
  MUSE_APPLICATION_VIEW,
  MUSE_APPLY_BLOCK_REASON,
  type MuseApplicationStatusValue,
} from "../constants/museApplication.constants";
import { resolveMuseApplicationView } from "./museApplicationView";

const buildApplication = (status: MuseApplicationStatusValue): MuseApplication => ({
  id: "application-1",
  method: MUSE_APPLICATION_METHOD.SOCIAL_PROFILE,
  status,
  socialPlatform: "INSTAGRAM",
  socialHandle: "ava",
  socialProfileUrl: "https://www.instagram.com/ava/",
  introduction: "Intro",
  whyMuse: "Why",
  styleInterests: ["minimal"],
  contentExperience: null,
  preferredChannel: null,
  termsVersion: "2026-12-04",
  marketingOptIn: false,
  submittedAt: "2026-12-01T00:00:00.000Z",
  decidedAt: null,
  decisionReason: null,
  moreInfoRequest: null,
  reapplyAllowedAt: null,
  images: [],
});

const buildState = (overrides: Partial<MyMuseApplicationState>): MyMuseApplicationState => ({
  application: null,
  canApply: true,
  cannotApplyReason: null,
  ...overrides,
});

describe("resolveMuseApplicationView", () => {
  it("shows the form to a shopper who never applied", () => {
    expect(resolveMuseApplicationView(buildState({}))).toBe(MUSE_APPLICATION_VIEW.FORM);
  });

  it.each([MUSE_APPLICATION_STATUS.PENDING_REVIEW, MUSE_APPLICATION_STATUS.UNDER_REVIEW])(
    "shows the status card while the application is %s",
    (status) => {
      const state = buildState({
        application: buildApplication(status),
        canApply: false,
        cannotApplyReason: MUSE_APPLY_BLOCK_REASON.ACTIVE_APPLICATION,
      });

      expect(resolveMuseApplicationView(state)).toBe(MUSE_APPLICATION_VIEW.IN_REVIEW);
    },
  );

  it("opens the edit form when the team asked for more information", () => {
    const state = buildState({
      application: buildApplication(MUSE_APPLICATION_STATUS.MORE_INFO_REQUIRED),
      canApply: false,
      cannotApplyReason: MUSE_APPLY_BLOCK_REASON.ACTIVE_APPLICATION,
    });

    expect(resolveMuseApplicationView(state)).toBe(MUSE_APPLICATION_VIEW.EDIT_FORM);
  });

  it("congratulates an approved muse", () => {
    const state = buildState({
      application: buildApplication(MUSE_APPLICATION_STATUS.APPROVED),
      canApply: false,
      cannotApplyReason: MUSE_APPLY_BLOCK_REASON.ALREADY_A_MUSE,
    });

    expect(resolveMuseApplicationView(state)).toBe(MUSE_APPLICATION_VIEW.APPROVED);
  });

  it("holds a rejected applicant back until the waiting period is over", () => {
    const state = buildState({
      application: buildApplication(MUSE_APPLICATION_STATUS.REJECTED),
      canApply: false,
      cannotApplyReason: MUSE_APPLY_BLOCK_REASON.REAPPLY_COOLDOWN,
    });

    expect(resolveMuseApplicationView(state)).toBe(MUSE_APPLICATION_VIEW.REJECTED_COOLDOWN);
  });

  it("shows the form again once a rejection's waiting period is over", () => {
    const state = buildState({ application: buildApplication(MUSE_APPLICATION_STATUS.REJECTED) });

    expect(resolveMuseApplicationView(state)).toBe(MUSE_APPLICATION_VIEW.FORM);
  });

  it("shows the form again after a withdrawal", () => {
    const state = buildState({ application: buildApplication(MUSE_APPLICATION_STATUS.WITHDRAWN) });

    expect(resolveMuseApplicationView(state)).toBe(MUSE_APPLICATION_VIEW.FORM);
  });

  it("explains that team and brand accounts cannot apply", () => {
    const state = buildState({
      canApply: false,
      cannotApplyReason: MUSE_APPLY_BLOCK_REASON.STAFF_OR_BRAND_ACCOUNT,
    });

    expect(resolveMuseApplicationView(state)).toBe(MUSE_APPLICATION_VIEW.STAFF_OR_BRAND);
  });

  it("falls back to an unavailable message when nothing else explains the block", () => {
    expect(resolveMuseApplicationView(buildState({ canApply: false }))).toBe(
      MUSE_APPLICATION_VIEW.UNAVAILABLE,
    );
  });
});
