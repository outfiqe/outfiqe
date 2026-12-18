import { millisecondsInDay } from "date-fns/constants";

import { BrandActivityAction } from "#generated/prisma/enums.js";

export const DEFAULT_BRAND_ACTIVITY_PAGE_SIZE = 25;
export const MAX_BRAND_ACTIVITY_PAGE_SIZE = 100;
export const MAX_BRAND_ACTIVITY_FILTER_OPTIONS = 200;

export const BRAND_ACTIVITY_RETENTION_DAYS = 730;
export const BRAND_ACTIVITY_RETENTION_BATCH_SIZE = 1000;
export const BRAND_ACTIVITY_RETENTION_MAX_BATCHES = 50;
export const BRAND_ACTIVITY_RETENTION_SWEEP_INTERVAL_MS = millisecondsInDay;

export const BRAND_ACTIVITY_AREAS = {
  products: [
    BrandActivityAction.PRODUCT_CREATED,
    BrandActivityAction.PRODUCT_UPDATED,
    BrandActivityAction.PRODUCT_DELETED,
    BrandActivityAction.PRODUCT_SIZE_CHART_CHANGED,
  ],
  prices: [BrandActivityAction.PRODUCT_PRICE_CHANGED],
  discounts: [
    BrandActivityAction.DISCOUNT_SET,
    BrandActivityAction.DISCOUNT_UPDATED,
    BrandActivityAction.DISCOUNT_REMOVED,
  ],
  stock: [BrandActivityAction.STOCK_ADJUSTED],
  sizeStandards: [
    BrandActivityAction.SIZE_STANDARD_CREATED,
    BrandActivityAction.SIZE_STANDARD_UPDATED,
    BrandActivityAction.SIZE_STANDARD_ARCHIVED,
  ],
  orders: [
    BrandActivityAction.ORDER_ADVANCED,
    BrandActivityAction.ORDER_CANCELLATION_REQUESTED,
    BrandActivityAction.ORDER_ITEMS_REPORTED_UNAVAILABLE,
    BrandActivityAction.ORDER_MARKED_READY_FOR_PICKUP,
  ],
  returns: [BrandActivityAction.RETURN_CONFIRMED],
  pickupLocations: [
    BrandActivityAction.PICKUP_LOCATION_CREATED,
    BrandActivityAction.PICKUP_LOCATION_UPDATED,
    BrandActivityAction.PICKUP_LOCATION_MADE_DEFAULT,
    BrandActivityAction.PICKUP_LOCATION_REMOVED,
  ],
  tagReviews: [BrandActivityAction.TAG_APPROVED, BrandActivityAction.TAG_REJECTED],
  outfitOffers: [
    BrandActivityAction.OUTFIT_OFFER_SENT,
    BrandActivityAction.OUTFIT_OFFER_CANCELLED,
    BrandActivityAction.OUTFIT_OFFER_ACCEPTED,
    BrandActivityAction.OUTFIT_OFFER_DECLINED,
  ],
  staff: [
    BrandActivityAction.STAFF_INVITED,
    BrandActivityAction.STAFF_INVITE_REVOKED,
    BrandActivityAction.STAFF_JOINED,
    BrandActivityAction.STAFF_REMOVED,
    BrandActivityAction.STAFF_REACTIVATED,
    BrandActivityAction.STAFF_ROLE_CHANGED,
  ],
  roles: [
    BrandActivityAction.ROLE_CREATED,
    BrandActivityAction.ROLE_UPDATED,
    BrandActivityAction.ROLE_DELETED,
  ],
  bankAccounts: [
    BrandActivityAction.BANK_ACCOUNT_ADDED,
    BrandActivityAction.BANK_ACCOUNT_MADE_DEFAULT,
  ],
  withdrawals: [BrandActivityAction.WITHDRAWAL_REQUESTED],
  brandProfile: [BrandActivityAction.BRAND_PROFILE_UPDATED],
  workspace: [BrandActivityAction.WORKSPACE_CREATED],
  exports: [BrandActivityAction.DATA_EXPORTED],
  access: [BrandActivityAction.PERMISSION_DENIED],
} as const;

export type BrandActivityArea = keyof typeof BRAND_ACTIVITY_AREAS;

export const BRAND_ACTIVITY_TARGET_TYPE = {
  PRODUCT: "product",
  SIZE_STANDARD: "size_standard",
  BRAND: "brand",
  FULFILMENT_GROUP: "fulfilment_group",
  PICKUP_LOCATION: "pickup_location",
  RETURN: "return",
  TAG_REVIEW: "tag_review",
  OUTFIT_OFFER: "outfit_offer",
  BANK_ACCOUNT: "bank_account",
  WITHDRAWAL: "withdrawal",
  DATA_EXPORT: "data_export",
  WORKSPACE: "workspace",
  STAFF_MEMBER: "staff_member",
  STAFF_INVITE: "staff_invite",
  STAFF_ROLE: "staff_role",
} as const;

export const OWNER_ONLY_ATTEMPT = "owner_only";
export const SELF_DEALING_ATTEMPT = "self_dealing";
export const STAFF_OWN_BRAND_PURCHASE_ATTEMPT = "staff_own_brand_purchase";
export const STAFF_OWN_BRAND_SWAP_ATTEMPT = "staff_own_brand_swap";
