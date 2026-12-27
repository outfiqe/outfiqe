import { ApiClientError } from "@/shared/lib/apiClient";

const DISCOUNT_NOT_FOUND_CODE = "DISCOUNT_NOT_FOUND";

export const isDiscountNotFoundError = (error: unknown): boolean =>
  error instanceof ApiClientError && error.code === DISCOUNT_NOT_FOUND_CODE;
