import { describe, expect, it } from "vitest";

import { MUSE_APPLICATION_METHOD, MUSE_APPLY_ACCESS } from "../constants/museApplication.constants";
import { getAllowedMuseMethods, resolveMuseApplyAccess } from "./museApplyAccess";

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

describe("getAllowedMuseMethods", () => {
  it("lets an eligible member apply with their Outfiqe profile only", () => {
    expect(getAllowedMuseMethods(MUSE_APPLY_ACCESS.ELIGIBLE)).toEqual([
      MUSE_APPLICATION_METHOD.ON_PLATFORM,
    ]);
  });

  it("keeps the Outfiqe profile method away from an invited member who has not qualified", () => {
    expect(getAllowedMuseMethods(MUSE_APPLY_ACCESS.INVITED_ONLY)).toEqual([
      MUSE_APPLICATION_METHOD.SOCIAL_PROFILE,
      MUSE_APPLICATION_METHOD.OUTFIT_PHOTOS,
    ]);
  });

  it("offers every method to a member who is eligible and invited", () => {
    expect(getAllowedMuseMethods(MUSE_APPLY_ACCESS.ELIGIBLE_AND_INVITED)).toHaveLength(3);
  });

  it("offers no method when the application is closed or the member is already a muse", () => {
    expect(getAllowedMuseMethods(MUSE_APPLY_ACCESS.CLOSED)).toEqual([]);
    expect(getAllowedMuseMethods(MUSE_APPLY_ACCESS.ALREADY_A_MUSE)).toEqual([]);
  });
});
