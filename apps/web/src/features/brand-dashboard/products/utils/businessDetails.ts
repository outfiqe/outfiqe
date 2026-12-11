import type { BrandComplianceOverview } from "@outfiqe/types";

import { ApiClientError } from "@/shared/lib/apiClient";

const BUSINESS_DETAILS_REQUIRED_CODE = "BUSINESS_DETAILS_REQUIRED";

export type BusinessDetailsGap = "NOT_ADDED" | "SENT_BACK";

export const findBusinessDetailsGap = (
  overview: BrandComplianceOverview | undefined,
): BusinessDetailsGap | null => {
  if (!overview) return null;
  if (!overview.verification) return "NOT_ADDED";
  return overview.verification.status === "REJECTED" ? "SENT_BACK" : null;
};

export const isMissingBusinessDetailsError = (error: unknown): boolean =>
  error instanceof ApiClientError && error.code === BUSINESS_DETAILS_REQUIRED_CODE;
