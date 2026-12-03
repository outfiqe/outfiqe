import type { MyMuseApplicationState } from "../api/museApplicationSchemas";
import {
  MUSE_APPLICATION_STATUS,
  MUSE_APPLICATION_VIEW,
  MUSE_APPLY_BLOCK_REASON,
  type MuseApplicationView,
} from "../constants/museApplication.constants";

export const resolveMuseApplicationView = ({
  application,
  canApply,
  cannotApplyReason,
}: MyMuseApplicationState): MuseApplicationView => {
  if (cannotApplyReason === MUSE_APPLY_BLOCK_REASON.STAFF_OR_BRAND_ACCOUNT) {
    return MUSE_APPLICATION_VIEW.STAFF_OR_BRAND;
  }
  if (
    cannotApplyReason === MUSE_APPLY_BLOCK_REASON.ALREADY_A_MUSE ||
    application?.status === MUSE_APPLICATION_STATUS.APPROVED
  ) {
    return MUSE_APPLICATION_VIEW.APPROVED;
  }

  switch (application?.status) {
    case MUSE_APPLICATION_STATUS.PENDING_REVIEW:
    case MUSE_APPLICATION_STATUS.UNDER_REVIEW:
      return MUSE_APPLICATION_VIEW.IN_REVIEW;
    case MUSE_APPLICATION_STATUS.MORE_INFO_REQUIRED:
      return MUSE_APPLICATION_VIEW.EDIT_FORM;
    default:
      break;
  }

  if (canApply) return MUSE_APPLICATION_VIEW.FORM;
  if (application?.status === MUSE_APPLICATION_STATUS.REJECTED) {
    return MUSE_APPLICATION_VIEW.REJECTED_COOLDOWN;
  }
  return MUSE_APPLICATION_VIEW.UNAVAILABLE;
};
