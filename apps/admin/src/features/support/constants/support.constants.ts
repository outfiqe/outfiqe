import type { StatusDescription } from "@outfiqe/components";

import type {
  SupportCategoryValue,
  SupportPriorityValue,
  SupportSegmentValue,
  SupportStatusValue,
} from "../api/supportSchemas";

export const STATUS_DESCRIPTION: Record<SupportStatusValue, StatusDescription> = {
  NEW: { label: "New", tone: "negative" },
  OPEN: { label: "Open", tone: "neutral" },
  WAITING_ON_CUSTOMER: { label: "Waiting on customer", tone: "neutral" },
  RESOLVED: { label: "Resolved", tone: "positive" },
  CLOSED: { label: "Closed", tone: "neutral" },
};

export const CATEGORY_LABELS: Record<SupportCategoryValue, string> = {
  ORDER_ISSUE: "Order issue",
  PAYMENT: "Payment",
  RETURN_REFUND: "Return / refund",
  DELIVERY: "Delivery",
  ACCOUNT_ACCESS: "Account access",
  CREATOR_PROGRAM: "Muse programme",
  BRAND_PARTNER: "Brand / partner",
  REPORT_CONTENT: "Report content",
  FEEDBACK: "Feedback",
  OTHER: "Other",
};

export const SEGMENT_LABELS: Record<SupportSegmentValue, string> = {
  SHOPPER: "Shopper",
  CREATOR: "Muse",
  BRAND: "Brand",
  GUEST: "Guest",
};

export const PRIORITY_LABELS: Record<SupportPriorityValue, string> = {
  LOW: "Low",
  NORMAL: "Normal",
  HIGH: "High",
  URGENT: "Urgent",
};

export const PRIORITY_VALUES: SupportPriorityValue[] = ["LOW", "NORMAL", "HIGH", "URGENT"];
export const STATUS_FILTER_VALUES: SupportStatusValue[] = [
  "NEW",
  "OPEN",
  "WAITING_ON_CUSTOMER",
  "RESOLVED",
  "CLOSED",
];
export const CATEGORY_FILTER_VALUES: SupportCategoryValue[] = [
  "ORDER_ISSUE",
  "PAYMENT",
  "RETURN_REFUND",
  "DELIVERY",
  "ACCOUNT_ACCESS",
  "CREATOR_PROGRAM",
  "BRAND_PARTNER",
  "REPORT_CONTENT",
  "FEEDBACK",
  "OTHER",
];
