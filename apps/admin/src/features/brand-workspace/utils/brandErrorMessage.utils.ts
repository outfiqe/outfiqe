import { ApiClientError } from "@/lib/apiClient";
import { getErrorMessage } from "@/lib/errorMessages";

import { BRAND_ERROR_CODE } from "../constants/brandPermission.constants";

const SELF_DEALING_MESSAGE = "You can't handle your own order.";
const PERMISSION_DENIED_MESSAGE = "Your role doesn't allow you to do this.";

export const getBrandActionErrorMessage = (error: unknown): string => {
  if (error instanceof ApiClientError) {
    if (error.code === BRAND_ERROR_CODE.SELF_DEALING) return SELF_DEALING_MESSAGE;
    if (error.code === BRAND_ERROR_CODE.PERMISSION_DENIED) return PERMISSION_DENIED_MESSAGE;
  }
  return getErrorMessage(error);
};
