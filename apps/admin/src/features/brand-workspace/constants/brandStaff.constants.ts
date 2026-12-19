import { BRAND_PERMISSION, type BrandPermissionKey } from "./brandPermission.constants";

export const WORKSPACE_READ_PERMISSION_KEY = "org:read";
export const MEMBERS_READ_PERMISSION_KEY = "members:read";

export type BrandPermissionArea = {
  id: string;
  label: string;
  description: string;
  permissionKeys: readonly BrandPermissionKey[];
};

export const BRAND_PERMISSION_AREAS: readonly BrandPermissionArea[] = [
  {
    id: "overview",
    label: "Overview",
    description: "See the brand dashboard with sales, orders and stock at a glance.",
    permissionKeys: [BRAND_PERMISSION.OVERVIEW_VIEW],
  },
  {
    id: "products",
    label: "Products",
    description: "Browse the catalogue, and add or edit products, photos and sizes.",
    permissionKeys: [
      BRAND_PERMISSION.PRODUCTS_VIEW,
      BRAND_PERMISSION.PRODUCTS_CREATE,
      BRAND_PERMISSION.PRODUCTS_EDIT,
    ],
  },
  {
    id: "prices",
    label: "Prices",
    description: "Change prices and put products on sale.",
    permissionKeys: [BRAND_PERMISSION.PRICES_MANAGE],
  },
  {
    id: "stock",
    label: "Stock",
    description: "Adjust how many of each item you have in stock.",
    permissionKeys: [BRAND_PERMISSION.STOCK_MANAGE],
  },
  {
    id: "orders",
    label: "Orders",
    description: "See orders, and confirm, pack and hand them over for delivery.",
    permissionKeys: [BRAND_PERMISSION.ORDERS_VIEW, BRAND_PERMISSION.ORDERS_HANDLE],
  },
  {
    id: "returns",
    label: "Returns",
    description: "Review return requests and decide what happens to returned items.",
    permissionKeys: [BRAND_PERMISSION.RETURNS_HANDLE],
  },
  {
    id: "pickup-locations",
    label: "Pickup locations",
    description: "Add and change the places where couriers collect your orders.",
    permissionKeys: [BRAND_PERMISSION.PICKUP_LOCATIONS_MANAGE],
  },
  {
    id: "tag-reviews",
    label: "Tag reviews",
    description: "Approve or reject the product tags muses add to their posts.",
    permissionKeys: [BRAND_PERMISSION.TAG_REVIEWS_MANAGE],
  },
  {
    id: "outfit-offers",
    label: "Outfit offers",
    description: "Answer offers to feature your products in outfits.",
    permissionKeys: [BRAND_PERMISSION.OUTFIT_OFFERS_MANAGE],
  },
  {
    id: "earnings",
    label: "Earnings",
    description: "See what the brand has earned and what has been paid out.",
    permissionKeys: [BRAND_PERMISSION.EARNINGS_VIEW],
  },
  {
    id: "activity-log",
    label: "Activity log",
    description: "Read who changed what in the brand, including refused attempts.",
    permissionKeys: [BRAND_PERMISSION.ACTIVITY_LOG_VIEW],
  },
];

export const BRAND_PERMISSION_KEY_SET: ReadonlySet<string> = new Set(
  BRAND_PERMISSION_AREAS.flatMap(({ permissionKeys }) => permissionKeys),
);

export const OWNER_ONLY_CAPABILITIES = [
  "Bank details",
  "Withdrawals",
  "Staff and roles",
  "The brand agreement",
  "Transferring ownership",
] as const;
