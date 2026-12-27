import type {
  BrandPlatformComponents,
  BrandProductDetailProduct,
  BrandReturnRowReturn,
  BrandTagReviewCardReview,
} from "../brand-dashboard/brandDashboard.types";

export const platformComponents: BrandPlatformComponents = {
  LinkComponent: ({ children, ...linkProps }) => <a {...linkProps}>{children}</a>,
  ImageComponent: ({ src, alt }) => <img src={src} alt={alt} />,
};

export const buildProduct = (
  overrides: Partial<BrandProductDetailProduct> = {},
): BrandProductDetailProduct => ({
  id: "p-1",
  name: "Linen shirt",
  imageUrl: "https://img.test/front.jpg",
  imageUrls: ["https://img.test/front.jpg"],
  price: 2500,
  effectivePrice: 2500,
  status: "APPROVED",
  isSoldOut: false,
  lowStock: false,
  activeDiscount: null,
  categories: ["men", "summer"],
  sizes: [{ id: "s-m", label: "M", stock: 4, fitRange: null }],
  isStretchable: null,
  isThrift: false,
  thriftConditionNotes: null,
  ...overrides,
});

export const buildReturn = (
  overrides: Partial<BrandReturnRowReturn> = {},
): BrandReturnRowReturn => ({
  id: "r-1",
  orderId: "a1b2c3d4-0000-0000-0000-000000000000",
  source: "PARCEL_RETURNED",
  status: "DROPPED_OFF",
  droppedOffAt: "2026-12-02T00:00:00.000Z",
  isAutoConfirmed: false,
  lines: [
    { productName: "Linen shirt", imageUrl: null, sizeLabel: "M", resellableQty: 2, damagedQty: 1 },
  ],
  ...overrides,
});

export const buildTagReview = (
  overrides: Partial<BrandTagReviewCardReview> = {},
): BrandTagReviewCardReview => ({
  lookImageUrl: "https://img.test/look.jpg",
  submittedAt: "2026-12-01T00:00:00.000Z",
  reviewStatus: "PENDING",
  approvalSource: null,
  rejectionNote: null,
  taggedAs: "MEMBER",
  sizeWorn: "M",
  isVerifiedBuyer: true,
  isTrustedCreator: false,
  creator: { name: "Asha", handle: "asha" },
  product: { name: "Linen shirt" },
  ...overrides,
});
