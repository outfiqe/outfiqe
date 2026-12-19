import { describe, expect, it } from "vitest";

import { MUSE_APPLY_ACCESS } from "../constants/museApplication.constants";
import { canApplyWithAccess, resolveMuseApplyAccess } from "./museApplyAccess";

const NOT_ELIGIBLE_NOT_INVITED = { isAlreadyMuse: false, isEligible: false, isInvited: false };

describe("resolveMuseApplyAccess", () => {
  it.each([
    [{ ...NOT_ELIGIBLE_NOT_INVITED }, MUSE_APPLY_ACCESS.CLOSED],
    [{ ...NOT_ELIGIBLE_NOT_INVITED, isEligible: true }, MUSE_APPLY_ACCESS.ELIGIBLE],
    [{ ...NOT_ELIGIBLE_NOT_INVITED, isInvited: true }, MUSE_APPLY_ACCESS.INVITED_ONLY],
    [
      { ...NOT_ELIGIBLE_NOT_INVITED, isEligible: true, isInvited: true },
      MUSE_APPLY_ACCESS.ELIGIBLE_AND_INVITED,
    ],
    [{ isAlreadyMuse: true, isEligible: true, isInvited: true }, MUSE_APPLY_ACCESS.ALREADY_A_MUSE],
  ])("maps %j to %s", (eligibility, expectedAccess) => {
    expect(resolveMuseApplyAccess(eligibility)).toBe(expectedAccess);
  });
});

describe("canApplyWithAccess", () => {
  it.each([
    [MUSE_APPLY_ACCESS.ELIGIBLE, true],
    [MUSE_APPLY_ACCESS.INVITED_ONLY, true],
    [MUSE_APPLY_ACCESS.ELIGIBLE_AND_INVITED, true],
    [MUSE_APPLY_ACCESS.CLOSED, false],
    [MUSE_APPLY_ACCESS.ALREADY_A_MUSE, false],
  ])("maps %s to %s", (access, expectedCanApply) => {
    expect(canApplyWithAccess(access)).toBe(expectedCanApply);
  });
});
