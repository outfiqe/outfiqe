import type { StatusDescription } from "@outfiqe/components";

import type { BrandApplicationStatusValue } from "../api/brandApplicationsSchemas";

export const BRAND_APPLICATION_STATUS_DESCRIPTION: Record<
  BrandApplicationStatusValue,
  StatusDescription
> = {
  PENDING: { label: "Pending", tone: "neutral" },
  APPROVED: { label: "Approved", tone: "positive" },
  REJECTED: { label: "Rejected", tone: "negative" },
};
