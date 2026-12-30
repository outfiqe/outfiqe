export const PRODUCT_AUDIENCE_VALUES = ["WOMEN", "MEN", "UNISEX"] as const;

export type ProductAudience = (typeof PRODUCT_AUDIENCE_VALUES)[number];

export const PRODUCT_AUDIENCE = {
  WOMEN: "WOMEN",
  MEN: "MEN",
  UNISEX: "UNISEX",
} as const satisfies Record<string, ProductAudience>;

export const PRODUCT_AUDIENCE_LABEL: Record<ProductAudience, string> = {
  WOMEN: "Women",
  MEN: "Men",
  UNISEX: "Unisex",
};

export const PRODUCT_AUDIENCES_SHOWN_FOR: Record<ProductAudience, readonly ProductAudience[]> = {
  WOMEN: [PRODUCT_AUDIENCE.WOMEN, PRODUCT_AUDIENCE.UNISEX],
  MEN: [PRODUCT_AUDIENCE.MEN, PRODUCT_AUDIENCE.UNISEX],
  UNISEX: [PRODUCT_AUDIENCE.UNISEX],
};

export const parseProductAudience = (
  value: string | null | undefined,
): ProductAudience | undefined =>
  PRODUCT_AUDIENCE_VALUES.find((audience) => audience === value?.toUpperCase());

export const toProductAudienceParam = (audience: ProductAudience): string => audience.toLowerCase();
