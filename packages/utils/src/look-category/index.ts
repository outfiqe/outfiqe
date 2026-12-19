export const LOOK_CATEGORY_VALUES = [
  "OUTFIT",
  "STYLING_IDEA",
  "PRODUCT_FIND",
  "REVIEW",
  "TREND_TALK",
] as const;

export type LookCategoryValue = (typeof LOOK_CATEGORY_VALUES)[number];

export const LOOK_CATEGORY_LABEL: Record<LookCategoryValue, string> = {
  OUTFIT: "Outfit",
  STYLING_IDEA: "Styling idea",
  PRODUCT_FIND: "Product find",
  REVIEW: "Review",
  TREND_TALK: "Trend talk",
};
