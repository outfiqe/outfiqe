import { describe, expect, it } from "vitest";

import { DiscountType, ImageProcessingStatus, ProductStatus } from "#generated/prisma/enums.js";

import type {
  ProductDiscountRecord,
  ProductFirstImageAsset,
  ProductWithStockSizesAndImages,
} from "./product.types.js";

type ProductFixture = Omit<ProductWithStockSizesAndImages, "images"> & {
  images: (ProductFirstImageAsset & { url: string })[];
};
import {
  hasCompleteSizeChart,
  isLowStock,
  isNew,
  isThriftSoldOut,
  recommendInStockFitSize,
  sumStock,
  toBrandSummary,
  toDiscountView,
  toProductActivityState,
  toPublicProduct,
  toStockChanges,
  toSuggestion,
} from "./product.utils.js";

const buildDiscount = (overrides: Partial<ProductDiscountRecord> = {}): ProductDiscountRecord => ({
  id: "discount-1",
  discountType: DiscountType.PERCENT,
  percentBasisPoints: 2_000,
  fixedAmount: null,
  startsAt: new Date("2026-01-01T00:00:00.000Z"),
  endsAt: null,
  isActive: true,
  ...overrides,
});

const buildProduct = (overrides: Partial<ProductFixture> = {}): ProductFixture => ({
  id: "product-1",
  brandId: "brand-1",
  name: "Jacket",
  price: 2_000,
  productTypeId: "type-1",
  imageUrl: "jacket.png",
  lowStock: false,
  status: ProductStatus.APPROVED,
  reviewedAt: null,
  reviewedById: null,
  wornByCount: 0,
  createdAt: new Date("2020-01-01T00:00:00.000Z"),
  updatedAt: new Date("2020-01-01T00:00:00.000Z"),
  deletedAt: null,
  avgRating: null,
  reviewCount: 0,
  rating1Count: 0,
  rating2Count: 0,
  rating3Count: 0,
  rating4Count: 0,
  rating5Count: 0,
  audience: null,
  isThrift: false,
  thriftConditionRating: null,
  thriftConditionNotes: null,
  isStretchable: null,
  sizeStandardId: null,
  description: null,
  material: null,
  countryOfOrigin: null,
  careInstructions: null,
  warrantyTerms: null,
  manufacturerName: null,
  brand: { name: "Acme" },
  categories: [{ slug: "outerwear", name: "Outerwear" }],
  productType: { slug: "jacket", label: "Jacket" },
  totalStock: 10,
  sizes: [{ id: "size-1", label: "M", stock: 10, fitRange: null }],
  images: [{ url: "jacket.png" }],
  ...overrides,
});

describe("isNew", () => {
  it("is true for a product created just now", () => {
    expect(isNew(new Date())).toBe(true);
  });

  it("is false for a product created long ago", () => {
    expect(isNew(new Date("2000-01-01T00:00:00.000Z"))).toBe(false);
  });
});

describe("sumStock", () => {
  it("sums stock across sizes", () => {
    expect(sumStock([{ stock: 3 }, { stock: 7 }])).toBe(10);
  });

  it("returns 0 for no sizes", () => {
    expect(sumStock([])).toBe(0);
  });
});

describe("isLowStock", () => {
  it("is false at zero stock", () => {
    expect(isLowStock(0)).toBe(false);
  });

  it("is true just above zero and at the threshold", () => {
    expect(isLowStock(1)).toBe(true);
    expect(isLowStock(5)).toBe(true);
  });

  it("is false above the threshold", () => {
    expect(isLowStock(6)).toBe(false);
  });
});

describe("product audience in product views", () => {
  it("carries the label, or null, into the public and brand views", () => {
    expect(toPublicProduct(buildProduct({ audience: "MEN" })).audience).toBe("MEN");
    expect(toPublicProduct(buildProduct()).audience).toBeNull();
    expect(toBrandSummary(buildProduct({ audience: "WOMEN" })).audience).toBe("WOMEN");
  });
});

describe("isThriftSoldOut", () => {
  it("is false for a non-thrift product regardless of stock", () => {
    expect(isThriftSoldOut(false, 0)).toBe(false);
  });

  it("is true for a thrift product with zero stock", () => {
    expect(isThriftSoldOut(true, 0)).toBe(true);
  });

  it("is false for a thrift product that still has stock", () => {
    expect(isThriftSoldOut(true, 1)).toBe(false);
  });

  it("is false when totalStock isn't known", () => {
    expect(isThriftSoldOut(true, undefined)).toBe(false);
  });
});

describe("toDiscountView", () => {
  it("serializes dates and passes through the discount's fields", () => {
    const discount = buildDiscount({
      startsAt: new Date("2026-01-01T00:00:00.000Z"),
      endsAt: new Date("2026-02-01T00:00:00.000Z"),
    });
    expect(toDiscountView(discount)).toEqual({
      id: "discount-1",
      discountType: DiscountType.PERCENT,
      percentBasisPoints: 2_000,
      fixedAmount: null,
      startsAt: "2026-01-01T00:00:00.000Z",
      endsAt: "2026-02-01T00:00:00.000Z",
    });
  });

  it("serializes a null endsAt as null", () => {
    expect(toDiscountView(buildDiscount({ endsAt: null })).endsAt).toBeNull();
  });
});

describe("toSuggestion", () => {
  it("flattens the brand name and picks the display fields", () => {
    expect(toSuggestion(buildProduct())).toEqual({
      id: "product-1",
      name: "Jacket",
      brand: "Acme",
      imageUrl: "jacket.png",
    });
  });
});

describe("toPublicProduct", () => {
  it("shows the list price as the effective price when there is no active discount", () => {
    const view = toPublicProduct(buildProduct());
    expect(view.price).toBe(2_000);
    expect(view.effectivePrice).toBe(2_000);
    expect(view.discountPercent).toBeNull();
  });

  it("computes the discounted effective price and percent from an active discount", () => {
    const view = toPublicProduct(buildProduct({ discounts: [buildDiscount()] }));
    expect(view.effectivePrice).toBe(1_600);
    expect(view.discountPercent).toBe(20);
  });

  it("falls back to the stored lowStock flag when totalStock is not supplied", () => {
    const { totalStock: _totalStock, ...withoutStock } = buildProduct({ lowStock: true });
    const view = toPublicProduct(withoutStock);
    expect(view.lowStock).toBe(true);
  });

  it("computes lowStock from totalStock when it is supplied", () => {
    const view = toPublicProduct(buildProduct({ totalStock: 2, lowStock: false }));
    expect(view.lowStock).toBe(true);
  });

  it("defaults creatorBuyerCount and unitsSold to 0 when absent", () => {
    const view = toPublicProduct(buildProduct());
    expect(view.creatorBuyerCount).toBe(0);
    expect(view.unitsSold).toBe(0);
  });

  it("exposes a fallback-only responsive image when the first image has no processed asset", () => {
    const view = toPublicProduct(buildProduct());
    expect(view.image).toEqual({
      url: "jacket.png",
      lqip: null,
      width: null,
      height: null,
      sources: [],
    });
  });

  it("returns a null responsive image when the product has no imageUrl", () => {
    const view = toPublicProduct(buildProduct({ imageUrl: null, images: [] }));
    expect(view.image).toBeNull();
  });

  it("carries the thrift fields and marks a sold-out thrift item", () => {
    const view = toPublicProduct(
      buildProduct({
        isThrift: true,
        thriftConditionRating: "GOOD",
        thriftConditionNotes: "Small mark on the left cuff.",
        totalStock: 0,
      }),
    );
    expect(view.isThrift).toBe(true);
    expect(view.thriftConditionRating).toBe("GOOD");
    expect(view.thriftConditionNotes).toBe("Small mark on the left cuff.");
    expect(view.isSoldOut).toBe(true);
  });

  it("is not sold out for a thrift item that still has stock", () => {
    const view = toPublicProduct(buildProduct({ isThrift: true, totalStock: 3 }));
    expect(view.isSoldOut).toBe(false);
  });

  it("is never sold out for a non-thrift item at zero stock", () => {
    const view = toPublicProduct(buildProduct({ isThrift: false, totalStock: 0 }));
    expect(view.isSoldOut).toBe(false);
  });

  it("builds per-format srcSet and lqip from a completed image asset", () => {
    const view = toPublicProduct(
      buildProduct({
        images: [
          {
            url: "jacket.png",
            imageAsset: {
              status: ImageProcessingStatus.COMPLETED,
              lqip: "data:image/webp;base64,lqip",
              width: 1200,
              height: 1500,
              encodedVariants: [
                { width: 320, format: "avif", storageKey: "variants/abc/320w.avif", bytes: 10 },
                { width: 640, format: "avif", storageKey: "variants/abc/640w.avif", bytes: 20 },
                { width: 320, format: "webp", storageKey: "variants/abc/320w.webp", bytes: 12 },
              ],
            },
          },
        ],
      }),
    );
    expect(view.image?.lqip).toBe("data:image/webp;base64,lqip");
    expect(view.image?.sources.map((source) => source.format)).toEqual(["avif", "webp"]);
    const avifSource = view.image?.sources.find((source) => source.format === "avif");
    expect(avifSource?.srcSet).toContain("320w");
    expect(avifSource?.srcSet).toContain("640w");
  });
});

describe("toBrandSummary", () => {
  it("reports no active discount and the list price as effective when none is set", () => {
    const summary = toBrandSummary(buildProduct());
    expect(summary.price).toBe(2_000);
    expect(summary.effectivePrice).toBe(2_000);
    expect(summary.activeDiscount).toBeNull();
  });

  it("includes the active discount view and the discounted effective price", () => {
    const discount = buildDiscount({
      discountType: DiscountType.FIXED,
      percentBasisPoints: null,
      fixedAmount: 300,
    });
    const summary = toBrandSummary(buildProduct({ discounts: [discount] }));
    expect(summary.effectivePrice).toBe(1_700);
    expect(summary.activeDiscount).toEqual({
      id: "discount-1",
      discountType: DiscountType.FIXED,
      percentBasisPoints: null,
      fixedAmount: 300,
      startsAt: discount.startsAt.toISOString(),
      endsAt: null,
    });
  });

  it("maps categories, images and stock into the brand-facing shape", () => {
    const summary = toBrandSummary(buildProduct());
    expect(summary.categories).toEqual(["Outerwear"]);
    expect(summary.categorySlugs).toEqual(["outerwear"]);
    expect(summary.imageUrls).toEqual(["jacket.png"]);
    expect(summary.type).toBe("jacket");
    expect(summary.lowStock).toBe(false);
  });

  it("marks a sold-out thrift listing so the brand can see it was their only unit", () => {
    const summary = toBrandSummary(buildProduct({ isThrift: true, totalStock: 0 }));
    expect(summary.isThrift).toBe(true);
    expect(summary.isSoldOut).toBe(true);
  });
});

const MEDIUM_FIT_RANGE = { minHeightCm: 160, maxHeightCm: 170, minWeightKg: 55, maxWeightKg: 65 };

describe("hasCompleteSizeChart", () => {
  it("is true when the type takes charts and every size has a range", () => {
    expect(hasCompleteSizeChart(true, [{ fitRange: MEDIUM_FIT_RANGE }])).toBe(true);
  });

  it.each([
    ["the type doesn't take charts", false, [{ fitRange: MEDIUM_FIT_RANGE }]],
    ["a size has no range", true, [{ fitRange: MEDIUM_FIT_RANGE }, { fitRange: null }]],
    ["there are no sizes", true, []],
  ])("is false when %s", (_description, supportsFitRanges, sizes) => {
    expect(hasCompleteSizeChart(supportsFitRanges, sizes)).toBe(false);
  });
});

describe("recommendInStockFitSize", () => {
  const LARGE_FIT_RANGE = { minHeightCm: 170, maxHeightCm: 180, minWeightKg: 65, maxWeightKg: 75 };

  it("recommends the fitting size", () => {
    expect(
      recommendInStockFitSize(
        {
          isStretchable: false,
          sizes: [
            { id: "size-m", label: "M", stock: 2, fitRange: MEDIUM_FIT_RANGE },
            { id: "size-l", label: "L", stock: 2, fitRange: LARGE_FIT_RANGE },
          ],
        },
        { heightCm: 165, weightKg: 60 },
      ),
    ).toEqual({ sizeId: "size-m", label: "M" });
  });

  it("skips a sold-out size", () => {
    expect(
      recommendInStockFitSize(
        {
          isStretchable: false,
          sizes: [
            { id: "size-m", label: "M", stock: 0, fitRange: MEDIUM_FIT_RANGE },
            { id: "size-l", label: "L", stock: 2, fitRange: LARGE_FIT_RANGE },
          ],
        },
        { heightCm: 170, weightKg: 65 },
      ),
    ).toEqual({ sizeId: "size-l", label: "L" });
  });

  it("falls back to the nearest size when none fits", () => {
    expect(
      recommendInStockFitSize(
        {
          isStretchable: null,
          sizes: [{ id: "size-m", label: "M", stock: 2, fitRange: MEDIUM_FIT_RANGE }],
        },
        { heightCm: 200, weightKg: 100 },
      ),
    ).toEqual({ sizeId: "size-m", label: "M" });
  });

  it("returns nothing without a chart", () => {
    expect(
      recommendInStockFitSize(
        { isStretchable: null, sizes: [{ id: "size-m", label: "M", stock: 2, fitRange: null }] },
        { heightCm: 165, weightKg: 60 },
      ),
    ).toBeNull();
  });
});

describe("toProductActivityState", () => {
  const TRACKED_SOURCE = {
    name: "Jacket",
    price: 2_000,
    productTypeId: "type-1",
    lowStock: false,
    description: null,
    material: "Wool",
    countryOfOrigin: null,
    careInstructions: null,
    warrantyTerms: null,
    manufacturerName: null,
    sizeStandardId: null,
    isStretchable: null,
    audience: null,
    isThrift: false,
    thriftConditionRating: null,
    thriftConditionNotes: null,
    categories: [{ slug: "winter" }, { slug: "outerwear" }],
    images: [{ url: "front.png" }, { url: "back.png" }],
    sizes: [
      { label: "S", fitRange: null },
      {
        label: "M",
        fitRange: { minHeightCm: 160, maxHeightCm: 170, minWeightKg: 55, maxWeightKg: 65 },
      },
    ],
  };

  it("keeps the scalar fields and flattens the lists into names", () => {
    const state = toProductActivityState(TRACKED_SOURCE);

    expect(state).toMatchObject({
      name: "Jacket",
      price: 2_000,
      material: "Wool",
      categories: ["outerwear", "winter"],
      images: ["front.png", "back.png"],
      sizes: ["S", "M"],
    });
  });

  it("maps each size label to its fit range", () => {
    const { sizeFitRanges } = toProductActivityState(TRACKED_SOURCE);

    expect(sizeFitRanges).toEqual({
      S: null,
      M: { minHeightCm: 160, maxHeightCm: 170, minWeightKg: 55, maxWeightKg: 65 },
    });
  });
});

describe("toStockChanges", () => {
  const SIZES_AFTER = [
    { id: "size-s", label: "S", stock: 8 },
    { id: "size-m", label: "M", stock: 2 },
    { id: "size-l", label: "L", stock: 5 },
  ];

  it("reports the old and new quantity for each adjusted size", () => {
    const changes = toStockChanges(SIZES_AFTER, [
      { sizeId: "size-s", delta: 3 },
      { sizeId: "size-m", delta: -4 },
    ]);

    expect(changes).toEqual({ S: { from: 5, to: 8 }, M: { from: 6, to: 2 } });
  });

  it("adds up repeated adjustments of one size and ignores sizes left unchanged", () => {
    const changes = toStockChanges(SIZES_AFTER, [
      { sizeId: "size-s", delta: 2 },
      { sizeId: "size-s", delta: 1 },
      { sizeId: "size-l", delta: 4 },
      { sizeId: "size-l", delta: -4 },
    ]);

    expect(changes).toEqual({ S: { from: 5, to: 8 } });
  });
});
