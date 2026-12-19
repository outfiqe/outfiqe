import type { MuseEligibility } from "../api/museApplicationSchemas";
import {
  MUSE_APPLICATION_METHOD,
  MUSE_APPLY_ACCESS,
  type MuseApplicationMethodValue,
  type MuseApplyAccess,
} from "../constants/museApplication.constants";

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

export const getAllowedMuseMethods = (access: MuseApplyAccess): MuseApplicationMethodValue[] => {
  switch (access) {
    case MUSE_APPLY_ACCESS.ELIGIBLE:
      return [MUSE_APPLICATION_METHOD.ON_PLATFORM];
    case MUSE_APPLY_ACCESS.INVITED_ONLY:
      return [MUSE_APPLICATION_METHOD.SOCIAL_PROFILE, MUSE_APPLICATION_METHOD.OUTFIT_PHOTOS];
    case MUSE_APPLY_ACCESS.ELIGIBLE_AND_INVITED:
      return [
        MUSE_APPLICATION_METHOD.ON_PLATFORM,
        MUSE_APPLICATION_METHOD.SOCIAL_PROFILE,
        MUSE_APPLICATION_METHOD.OUTFIT_PHOTOS,
      ];
    case MUSE_APPLY_ACCESS.ALREADY_A_MUSE:
    case MUSE_APPLY_ACCESS.CLOSED:
      return [];
    default: {
      const unhandledAccess: never = access;
      throw new Error(`Unhandled muse apply access: ${unhandledAccess}`);
    }
  }
};
