export const SAVED_QUERY_PARAM = {
  TAB: "tab",
} as const;

export const SAVED_TAB = {
  PRODUCTS: "products",
  POSTS: "posts",
} as const;

export type SavedTabValue = (typeof SAVED_TAB)[keyof typeof SAVED_TAB];

export const SAVED_TABS: { value: SavedTabValue; label: string }[] = [
  { value: SAVED_TAB.PRODUCTS, label: "Products" },
  { value: SAVED_TAB.POSTS, label: "Drops" },
];

export const WORK_ACCOUNT_CANNOT_SAVE_PRODUCT_MESSAGE =
  "Staff and rider accounts can't stash products — this keeps trending based on real audience activity.";

export const STASH_STATE_PRODUCT_QUERY_ROOTS = [
  "products",
  "brand-products",
  "collection-products",
  "wishlist",
] as const;
