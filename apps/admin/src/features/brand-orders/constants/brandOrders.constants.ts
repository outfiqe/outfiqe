import type { UnavailableItemReport } from "../api/brandOrdersSchemas";

export const UNAVAILABLE_REASON_MIN_LENGTH = 3;
export const UNAVAILABLE_REASON_MAX_LENGTH = 500;

export const UNAVAILABLE_REPORT_STATUS_LABEL: Record<UnavailableItemReport["status"], string> = {
  PENDING: "Waiting for Outfiqe",
  APPROVED: "Approved, buyer refunded",
  REJECTED: "Not approved, please send it",
};
