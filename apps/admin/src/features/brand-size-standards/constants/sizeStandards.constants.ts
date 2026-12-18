export const SIZE_STANDARD_NAME_MAX_LENGTH = 60;
export const SIZE_LABEL_MAX_LENGTH = 12;
export const MAX_SIZES_PER_STANDARD = 20;

export const SIZE_STANDARD_TEMPLATES = [
  { name: "Letter sizes", labels: ["XS", "S", "M", "L", "XL", "XXL"] },
  { name: "Waist sizes", labels: ["26", "28", "30", "32", "34", "36", "38", "40"] },
  { name: "Free size", labels: ["Free size"] },
] as const;

export const MOVE_STEP = {
  EARLIER: -1,
  LATER: 1,
} as const;
