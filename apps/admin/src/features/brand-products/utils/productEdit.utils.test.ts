import { describe, expect, it } from "vitest";

import type { BrandProduct } from "../api/brandProductsSchemas";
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
  sizes: [
    { id: "s-m", label: "M", stock: 4 },
    { id: "s-l", label: "L", stock: 0 },
  ],
  description: "Soft",
  material: null,
  countryOfOrigin: undefined,
};

const savedImages = product.imageUrls.map((url) => ({ url, assetId: null }));

describe("buildProductUpdate", () => {
  it("sends nothing when nothing changed", () => {
    const values = toProductEditFormValues(product);

    expect(
      buildProductUpdate({ product, values, images: savedImages, canChangePrice: true }),
    ).toEqual({});
  });

  it("sends only the fields that changed", () => {
    const values = {
      ...toProductEditFormValues(product),
      name: "Linen shirt v2",
      material: "Linen",
    };

    expect(
      buildProductUpdate({ product, values, images: savedImages, canChangePrice: true }),
    ).toEqual({ name: "Linen shirt v2", material: "Linen" });
  });

  it("includes the price only when the role may change prices", () => {
    const values = { ...toProductEditFormValues(product), price: "3000" };

    expect(
      buildProductUpdate({ product, values, images: savedImages, canChangePrice: true }).price,
    ).toBe(3000);
    expect(
      buildProductUpdate({ product, values, images: savedImages, canChangePrice: false }),
    ).toEqual({});
  });

  it("clears a saved detail by sending an empty string", () => {
    const values = { ...toProductEditFormValues(product), description: "" };

    expect(
      buildProductUpdate({ product, values, images: savedImages, canChangePrice: true }),
    ).toEqual({
      description: "",
    });
  });

  it("sends images with asset ids only for new uploads", () => {
    const images = [...savedImages, { url: "https://img.test/c.jpg", assetId: "asset-9" }];
    const values = toProductEditFormValues(product);

    expect(buildProductUpdate({ product, values, images, canChangePrice: true })).toEqual({
      imageUrls: ["https://img.test/a.jpg", "https://img.test/b.jpg", "https://img.test/c.jpg"],
      imageAssetIds: [null, null, "asset-9"],
    });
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
