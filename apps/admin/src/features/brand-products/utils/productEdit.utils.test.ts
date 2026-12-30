import { describe, expect, it } from "vitest";

import type { BrandProduct } from "../api/brandProductsSchemas";
import type { ProductFormValues } from "../schemas/productForm.schema";
import {
  buildProductUpdate,
  buildStockAdjustments,
  countTotalStock,
  haveImagesChanged,
  toProductEditFormValues,
} from "./productEdit.utils";

const product: BrandProduct = {
  id: "p-1",
  name: "Linen shirt",
  price: 2500,
  effectivePrice: 2500,
  activeDiscount: null,
  imageUrl: "https://img.test/a.jpg",
  imageUrls: ["https://img.test/a.jpg", "https://img.test/b.jpg"],
  lowStock: false,
  isSoldOut: false,
  status: "APPROVED",
  type: "shirt",
  categories: [],
  categorySlugs: ["men"],
  audience: null,
  isStretchable: true,
  isThrift: false,
  thriftConditionRating: null,
  thriftConditionNotes: null,
  sizes: [
    { id: "s-m", label: "M", stock: 4, fitRange: null },
    { id: "s-l", label: "L", stock: 0, fitRange: null },
  ],
  description: "Soft",
  material: null,
  countryOfOrigin: undefined,
};

const savedImages = product.imageUrls.map((url) => ({ url, assetId: null }));

const permissions = { canChangePrice: true, canChangeType: true, supportsFitRanges: true };

describe("buildProductUpdate", () => {
  it("sends the audience only once one is chosen", () => {
    const values: ProductFormValues = { ...toProductEditFormValues(product), audience: "UNISEX" };

    expect(buildProductUpdate({ product, values, images: savedImages, ...permissions })).toEqual({
      audience: "UNISEX",
    });
  });

  it("sends nothing when nothing changed", () => {
    const values = toProductEditFormValues(product);

    expect(buildProductUpdate({ product, values, images: savedImages, ...permissions })).toEqual(
      {},
    );
  });

  it("sends only the fields that changed", () => {
    const values = {
      ...toProductEditFormValues(product),
      name: "Linen shirt v2",
      material: "Linen",
    };

    expect(buildProductUpdate({ product, values, images: savedImages, ...permissions })).toEqual({
      name: "Linen shirt v2",
      material: "Linen",
    });
  });

  it("includes the price only when the role may change prices", () => {
    const values = { ...toProductEditFormValues(product), price: "3000" };

    expect(buildProductUpdate({ product, values, images: savedImages, ...permissions }).price).toBe(
      3000,
    );
    expect(
      buildProductUpdate({
        product,
        values,
        images: savedImages,
        ...permissions,
        canChangePrice: false,
      }),
    ).toEqual({});
  });

  it("clears a saved detail by sending an empty string", () => {
    const values = { ...toProductEditFormValues(product), description: "" };

    expect(buildProductUpdate({ product, values, images: savedImages, ...permissions })).toEqual({
      description: "",
    });
  });

  it("sends images with asset ids only for new uploads", () => {
    const images = [...savedImages, { url: "https://img.test/c.jpg", assetId: "asset-9" }];
    const values = toProductEditFormValues(product);

    expect(buildProductUpdate({ product, values, images, ...permissions })).toEqual({
      imageUrls: ["https://img.test/a.jpg", "https://img.test/b.jpg", "https://img.test/c.jpg"],
      imageAssetIds: [null, null, "asset-9"],
    });
  });
});

describe("buildProductUpdate type and condition", () => {
  const update = (changes: Partial<ProductFormValues>, canChangeType = true) =>
    buildProductUpdate({
      product,
      values: { ...toProductEditFormValues(product), ...changes },
      images: savedImages,
      ...permissions,
      canChangeType,
    });

  it("sends the new standard, sizes and cleared stretch with a type change", () => {
    const changes = { type: "jacket", sizeStandardId: "ss-1", isStretchable: null };

    expect(update(changes)).toEqual({
      type: "jacket",
      sizeStandardId: "ss-1",
      sizes: [],
      isStretchable: null,
    });
    expect(update(changes, false)).toEqual({});
  });

  it("sends only the condition field that changed on a thrift listing", () => {
    const thriftProduct: BrandProduct = {
      ...product,
      isThrift: true,
      thriftConditionRating: "GOOD",
      thriftConditionNotes: "Small mark",
    };

    expect(
      buildProductUpdate({
        product: thriftProduct,
        values: { ...toProductEditFormValues(thriftProduct), thriftConditionNotes: "Two marks" },
        images: savedImages,
        ...permissions,
      }),
    ).toEqual({ thriftConditionNotes: "Two marks" });
  });
});

describe("haveImagesChanged", () => {
  it("sees a removed or reordered image", () => {
    expect(haveImagesChanged(savedImages, savedImages.slice(0, 1))).toBe(true);
    expect(haveImagesChanged(savedImages, [...savedImages].reverse())).toBe(true);
  });

  it("sees no change for the same list", () => {
    expect(haveImagesChanged(savedImages, [...savedImages])).toBe(false);
  });
});

describe("buildStockAdjustments", () => {
  it("turns edited stock levels into deltas and skips untouched sizes", () => {
    expect(buildStockAdjustments(product.sizes, { "s-m": 4, "s-l": 7 })).toEqual([
      { sizeId: "s-l", delta: 7 },
    ]);
  });

  it("supports lowering stock", () => {
    expect(buildStockAdjustments(product.sizes, { "s-m": 1 })).toEqual([
      { sizeId: "s-m", delta: -3 },
    ]);
  });
});

describe("countTotalStock", () => {
  it("adds stock across sizes", () => {
    expect(countTotalStock(product.sizes)).toBe(4);
  });
});
