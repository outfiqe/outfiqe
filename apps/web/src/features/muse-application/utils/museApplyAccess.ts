import type { MuseEligibility } from "../api/museApplicationSchemas";
import { MUSE_APPLY_ACCESS, type MuseApplyAccess } from "../constants/museApplication.constants";

export const resolveMuseApplyAccess = ({
  isAlreadyMuse,
  isEligible,
  isInvited,
}: Pick<MuseEligibility, "isAlreadyMuse" | "isEligible" | "isInvited">): MuseApplyAccess => {
  if (isAlreadyMuse) return MUSE_APPLY_ACCESS.ALREADY_A_MUSE;
  if (isEligible && isInvited) return MUSE_APPLY_ACCESS.ELIGIBLE_AND_INVITED;
  if (isEligible) return MUSE_APPLY_ACCESS.ELIGIBLE;
  if (isInvited) return MUSE_APPLY_ACCESS.INVITED_ONLY;
  return MUSE_APPLY_ACCESS.CLOSED;
};

export const canApplyWithAccess = (access: MuseApplyAccess): boolean => {
  switch (access) {
    case MUSE_APPLY_ACCESS.ELIGIBLE:
    case MUSE_APPLY_ACCESS.INVITED_ONLY:
    case MUSE_APPLY_ACCESS.ELIGIBLE_AND_INVITED:
      return true;
    case MUSE_APPLY_ACCESS.ALREADY_A_MUSE:
    case MUSE_APPLY_ACCESS.CLOSED:
      return false;
    default: {
      const unhandledAccess: never = access;
      throw new Error(`Unhandled muse apply access: ${unhandledAccess}`);
    }
  }
};
