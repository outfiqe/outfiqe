export const BRAND_PERMISSION = {
  OVERVIEW_VIEW: "overview:view",
  PRODUCTS_VIEW: "products:view",
  PRODUCTS_CREATE: "products:create",
  PRODUCTS_EDIT: "products:edit",
  PRICES_MANAGE: "prices:manage",
  STOCK_MANAGE: "stock:manage",
  ORDERS_VIEW: "orders:view",
  ORDERS_HANDLE: "orders:handle",
  RETURNS_HANDLE: "returns:handle",
  PICKUP_LOCATIONS_MANAGE: "pickup_locations:manage",
  TAG_REVIEWS_MANAGE: "tag_reviews:manage",
  OUTFIT_OFFERS_MANAGE: "outfit_offers:manage",
  EARNINGS_VIEW: "earnings:view",
  ACTIVITY_LOG_VIEW: "activity_log:view",
} as const;

export type BrandPermissionKey = (typeof BRAND_PERMISSION)[keyof typeof BRAND_PERMISSION];

export const BRAND_ERROR_CODE = {
  SELF_DEALING: "BRAND_SELF_DEALING",
  PERMISSION_DENIED: "BRAND_PERMISSION_DENIED",
} as const;

export const BRAND_STAFF_ERROR_CODE = {
  OWNER_ONLY: "BRAND_OWNER_ONLY",
  EMAIL_NOT_ELIGIBLE: "EMAIL_NOT_ELIGIBLE",
  INVITE_NEEDS_SHOPPER_ACCOUNT: "INVITE_NEEDS_SHOPPER_ACCOUNT",
  SEAT_LIMIT_REACHED: "SEAT_LIMIT_REACHED",
  TARGET_OWNER_NOT_ELIGIBLE: "TARGET_OWNER_NOT_ELIGIBLE",
} as const;
