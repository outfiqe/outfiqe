import type { FitRange } from "@outfiqe/utils";
import type { ComponentType, ReactNode } from "react";

export type BrandLinkProps = {
  href: string;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
};

export type BrandImageProps = {
  src: string;
  alt: string;
  sizes: string;
};

export type BrandPlatformComponents = {
  LinkComponent: ComponentType<BrandLinkProps>;
  ImageComponent: ComponentType<BrandImageProps>;
};

export type BadgeTone = "neutral" | "positive" | "negative";

export type StatusDescription = { label: string; tone: BadgeTone };

export type BrandProductStatus = "PENDING" | "APPROVED" | "REJECTED";

export type BrandProductDiscount = {
  discountType: "PERCENT" | "FIXED";
  percentBasisPoints: number | null;
  fixedAmount: number | null;
  endsAt: string | null;
};

export type BrandProductCardProduct = {
  id: string;
  name: string;
  imageUrl: string | null;
  price: number;
  effectivePrice: number;
  status: BrandProductStatus;
  isSoldOut: boolean;
  lowStock: boolean;
};

export type BrandDiscountRowProduct = Pick<
  BrandProductCardProduct,
  "id" | "name" | "imageUrl" | "price" | "effectivePrice"
> & { activeDiscount: BrandProductDiscount | null };

export type BrandProductDetailProduct = BrandProductCardProduct &
  BrandDiscountRowProduct & {
    imageUrls: string[];
    categories: string[];
    sizes: { id: string; label: string; stock: number; fitRange: FitRange | null }[];
    isStretchable: boolean | null;
    isThrift: boolean;
    thriftConditionNotes: string | null;
    description?: string | null;
    material?: string | null;
    countryOfOrigin?: string | null;
    careInstructions?: string | null;
    warrantyTerms?: string | null;
    manufacturerName?: string | null;
  };

export type BrandShipmentStatus =
  "PLACED" | "PACKED" | "SHIPPED" | "DELIVERED" | "CANCELLED" | "RETURNED";

export type BrandShipmentStatusSource = {
  status: BrandShipmentStatus;
  fulfilmentMode: string;
  pickupStatus: string | null;
};

export type BrandOrderRowShipment = BrandShipmentStatusSource & {
  id: string;
  orderId: string;
  orderCreatedAt: string;
  itemCount: number;
  totalQty: number;
  firstItemProductName: string;
  firstItemImageUrl: string | null;
  shipToCity: string;
  trackingNumber: string | null;
  cancellationRequestedAt: string | null;
};

export type BrandReturnStatusValue = "AT_HUB" | "ON_ROUND" | "DROPPED_OFF" | "CONFIRMED";
export type BrandReturnSourceValue = "PARCEL_RETURNED" | "FAILED_INSPECTION";

export type BrandReturnRowLine = {
  productName: string;
  imageUrl: string | null;
  sizeLabel: string;
  resellableQty: number;
  damagedQty: number;
};

export type BrandReturnRowReturn = {
  id: string;
  orderId: string;
  source: BrandReturnSourceValue;
  status: BrandReturnStatusValue;
  droppedOffAt: string | null;
  isAutoConfirmed: boolean;
  lines: BrandReturnRowLine[];
};

export type BrandPayoutStatusValue = "PENDING" | "AVAILABLE" | "WITHDRAWN" | "VOIDED";

export type BrandSaleRowSale = {
  id: string;
  productName: string;
  imageUrl: string | null;
  grossAmount: number;
  platformFee: number;
  netAmount: number;
  status: BrandPayoutStatusValue;
  platformFundedDiscountApplied: boolean;
  createdAt: string;
};

export type BrandEarningsTotals = {
  totalPayouts: number;
  pending: number;
  available: number;
  withdrawn: number;
  buildCommissionEarnings: number;
};

export type BrandPickupLocationCardLocation = {
  label: string;
  contactName: string;
  contactPhone: string;
  address: string;
  landmark: string | null;
  city: string;
  latitude: number | null;
  longitude: number | null;
  openingNote: string | null;
  isDefault: boolean;
  isCoveredByOutfiqePickup: boolean;
};

export type BrandTagApprovalSource =
  "BRAND" | "POLICY_OPEN" | "TRUSTED_CREATOR" | "VERIFIED_BUYER" | "SLA" | "GRANDFATHERED";

export type BrandTagReviewCardReview = {
  lookImageUrl: string;
  submittedAt: string;
  reviewStatus: "PENDING" | "APPROVED" | "REJECTED";
  approvalSource: BrandTagApprovalSource | null;
  rejectionNote: string | null;
  taggedAs: "MEMBER" | "MUSE";
  sizeWorn: string | null;
  isVerifiedBuyer: boolean;
  isTrustedCreator: boolean;
  creator: { name: string; handle: string };
  product: { name: string };
};

export type BrandTagRejectionReason =
  | "NOT_OUR_PRODUCT"
  | "COUNTERFEIT_SUSPECTED"
  | "MISREPRESENTS_PRODUCT"
  | "POLICY_VIOLATION"
  | "OTHER";

export type BrandTagRejection = { reason: BrandTagRejectionReason; note?: string };

export type BrandTagStatusTab = BrandTagReviewCardReview["reviewStatus"];
export type BrandTagAuthor = BrandTagReviewCardReview["taggedAs"];
export type BrandTagAuthorFilter = "ALL" | BrandTagAuthor;
