import { ApiClientError } from "@/shared/lib/apiClient";

const BUSINESS_DETAILS_REQUIRED_CODE = "BUSINESS_DETAILS_REQUIRED";

export const isMissingBusinessDetailsError = (error: unknown): boolean =>
  error instanceof ApiClientError && error.code === BUSINESS_DETAILS_REQUIRED_CODE;
