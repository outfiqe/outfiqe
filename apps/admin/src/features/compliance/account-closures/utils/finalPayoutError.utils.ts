import { ApiClientError } from "@/lib/apiClient";
import { getErrorMessage } from "@/lib/errorMessages";

import { FINAL_PAYOUT_ERROR_MESSAGES } from "../constants/closureMessages.constants";

export const getFinalPayoutErrorMessage = (error: unknown): string =>
  (error instanceof ApiClientError ? FINAL_PAYOUT_ERROR_MESSAGES[error.code] : undefined) ??
  getErrorMessage(error);
