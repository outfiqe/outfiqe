import type {
  BrandEarningsTotals,
  BrandPayoutStatusValue,
  BrandProductStatus,
  BrandReturnSourceValue,
  BrandReturnStatusValue,
  BrandShipmentStatus,
  BrandTagApprovalSource,
  BrandTagAuthorFilter,
  BrandTagRejectionReason,
  BrandTagStatusTab,
  StatusDescription,
} from "./brandDashboard.types";

export const BRAND_CARD_CLASS_NAME = "rounded-2xl border border-border";
export const BRAND_FOCUS_CLASS_NAME =
  "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
export const BRAND_PRODUCT_GRID_CLASS_NAME = "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4";
export const DESTRUCTIVE_OUTLINE_CLASS_NAME =
  "border-destructive/40 text-destructive hover:bg-destructive hover:text-white";

export const PRODUCT_STATUS_DESCRIPTION: Record<BrandProductStatus, StatusDescription> = {
  PENDING: { label: "In review", tone: "neutral" },
  APPROVED: { label: "Live", tone: "positive" },
  REJECTED: { label: "Not approved", tone: "negative" },
};

export const SHIPMENT_STATUS_DESCRIPTION: Record<BrandShipmentStatus, StatusDescription> = {
  PLACED: { label: "To pack", tone: "neutral" },
  PACKED: { label: "Packed", tone: "positive" },
  SHIPPED: { label: "Shipped", tone: "positive" },
  DELIVERED: { label: "Delivered", tone: "positive" },
  CANCELLED: { label: "Cancelled", tone: "negative" },
  RETURNED: { label: "Returned", tone: "negative" },
};

export const PICKUP_STATUS_DESCRIPTION: Partial<Record<string, StatusDescription>> = {
  AWAITING_BRAND: { label: "To pack", tone: "neutral" },
  READY_FOR_PICKUP: { label: "Ready for pickup", tone: "positive" },
  PICKED_UP: { label: "Picked up", tone: "positive" },
  AT_HUB: { label: "At Outfiqe hub", tone: "positive" },
  RETURN_AT_HUB: { label: "Coming back", tone: "negative" },
  RETURNING_TO_BRAND: { label: "On its way back to you", tone: "negative" },
  RETURNED_TO_BRAND: { label: "Returned to you", tone: "negative" },
  CANCELLED: { label: "Cancelled", tone: "negative" },
};

export const OUTFIQE_FULFILMENT_MODE = "OUTFIQE_LOGISTICS";

export const RETURN_STATUS_LABEL: Record<BrandReturnStatusValue, string> = {
  AT_HUB: "At the Outfiqe hub",
  ON_ROUND: "On its way to you",
  DROPPED_OFF: "Handed to you, please confirm",
  CONFIRMED: "Received",
};
export const RETURN_AUTO_CONFIRMED_LABEL = "Received (confirmed automatically)";

export const RETURN_SOURCE_LABEL: Record<BrandReturnSourceValue, string> = {
  PARCEL_RETURNED: "The customer didn't take the parcel",
  FAILED_INSPECTION: "Failed our quality check",
};

export const PAYOUT_STATUS_DESCRIPTION: Record<BrandPayoutStatusValue, StatusDescription> = {
  PENDING: { label: "Pending", tone: "neutral" },
  AVAILABLE: { label: "Available", tone: "positive" },
  WITHDRAWN: { label: "Withdrawn", tone: "positive" },
  VOIDED: { label: "Voided", tone: "negative" },
};

export const EARNINGS_TILES: { key: keyof BrandEarningsTotals; label: string }[] = [
  { key: "totalPayouts", label: "Total earned" },
  { key: "pending", label: "Pending" },
  { key: "available", label: "Available" },
  { key: "withdrawn", label: "Withdrawn" },
  { key: "buildCommissionEarnings", label: "From builds" },
];

export const PICKUP_COVERAGE_MESSAGE = {
  COVERED: "Outfiqe collects your orders from here.",
  NOT_COVERED:
    "Outfiqe doesn't pick up from this area yet. Your main pickup location must be in a pickup area before you can list products.",
} as const;

export const BRAND_PAGE_COPY = {
  RETURNS:
    "Items our rider brings back. Confirm when you have them; items in good condition go back into your stock. If you don't confirm within 48 hours, we confirm for you.",
  DISCOUNTS:
    "Put a product on sale for a while. Shoppers see the sale price next to the list price.",
  PICKUP_LOCATIONS: "Where Outfiqe riders collect your orders. Orders use your main location.",
} as const;

export const TAG_APPROVAL_SOURCE_LABEL: Record<BrandTagApprovalSource, string> = {
  BRAND: "Approved by your team",
  POLICY_OPEN: "Approved automatically: your policy is open to all muses",
  TRUSTED_CREATOR: "Approved automatically: trusted muse",
  VERIFIED_BUYER: "Approved automatically: bought on Outfiqe",
  SLA: "Approved automatically: not reviewed within 7 days",
  GRANDFATHERED: "Already live before tag review launched",
};

export const REJECTION_NOTE_MAX_LENGTH = 280;

export const TAG_REJECTION_REASON_OPTIONS: { value: BrandTagRejectionReason; label: string }[] = [
  { value: "NOT_OUR_PRODUCT", label: "This isn't one of our products" },
  { value: "COUNTERFEIT_SUSPECTED", label: "This looks like a counterfeit" },
  { value: "MISREPRESENTS_PRODUCT", label: "The look misrepresents the product" },
  { value: "POLICY_VIOLATION", label: "It breaks our tagging policy" },
  { value: "OTHER", label: "Other (add a note)" },
];

export const TAG_REVIEW_TABS: { status: BrandTagStatusTab; label: string }[] = [
  { status: "PENDING", label: "Waiting" },
  { status: "APPROVED", label: "Approved" },
  { status: "REJECTED", label: "Declined" },
];

export const TAG_AUTHOR_FILTER_ALL = "ALL";

export const TAG_AUTHOR_FILTERS: { value: BrandTagAuthorFilter; label: string }[] = [
  { value: TAG_AUTHOR_FILTER_ALL, label: "All" },
  { value: "MEMBER", label: "Members" },
  { value: "MUSE", label: "Muses" },
];

export const TAG_REVIEW_EMPTY_COPY: Record<
  BrandTagAuthorFilter,
  Record<BrandTagStatusTab, string>
> = {
  ALL: {
    PENDING: "No tags waiting for review. New tags on your products will show up here.",
    APPROVED: "No approved tags yet.",
    REJECTED: "You haven't declined any tags.",
  },
  MEMBER: {
    PENDING: "No member tags waiting for review.",
    APPROVED: "No approved member tags yet.",
    REJECTED: "You haven't declined any member tags.",
  },
  MUSE: {
    PENDING: "No muse tags waiting for review.",
    APPROVED: "No approved muse tags yet.",
    REJECTED: "You haven't declined any muse tags.",
  },
};
