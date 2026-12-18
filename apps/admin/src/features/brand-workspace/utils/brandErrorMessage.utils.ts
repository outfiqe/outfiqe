import { ApiClientError } from "@/lib/apiClient";
import { getErrorMessage } from "@/lib/errorMessages";

import { BRAND_ERROR_CODE, BRAND_STAFF_ERROR_CODE } from "../constants/brandPermission.constants";

const SELF_DEALING_MESSAGE = "You can't handle your own order.";
const PERMISSION_DENIED_MESSAGE = "Your role doesn't allow you to do this.";

const STAFF_ERROR_MESSAGE: Record<string, string> = {
  [BRAND_STAFF_ERROR_CODE.OWNER_ONLY]: "Only the brand owner can manage staff and roles.",
  [BRAND_STAFF_ERROR_CODE.EMAIL_NOT_ELIGIBLE]:
    "That email can't be added as staff. Staff need a regular Outfiqe shopper account, so use their personal email.",
  [BRAND_STAFF_ERROR_CODE.INVITE_NEEDS_SHOPPER_ACCOUNT]:
    "This invite needs a regular Outfiqe shopper account. Ask the brand owner to send it to your personal email.",
  [BRAND_STAFF_ERROR_CODE.SEAT_LIMIT_REACHED]:
    "Every staff seat is in use. Remove someone or revoke a pending invite to free a seat.",
  [BRAND_STAFF_ERROR_CODE.TARGET_OWNER_NOT_ELIGIBLE]:
    "That person can't take over ownership of this workspace.",
};

export const getBrandStaffErrorMessage = (error: unknown): string => {
  if (error instanceof ApiClientError && error.code) {
    const staffMessage = STAFF_ERROR_MESSAGE[error.code];
    if (staffMessage) return staffMessage;
  }
  return getBrandActionErrorMessage(error);
};

export const getBrandActionErrorMessage = (error: unknown): string => {
  if (error instanceof ApiClientError) {
    if (error.code === BRAND_ERROR_CODE.SELF_DEALING) return SELF_DEALING_MESSAGE;
    if (error.code === BRAND_ERROR_CODE.PERMISSION_DENIED) return PERMISSION_DENIED_MESSAGE;
  }
  return getErrorMessage(error);
};
