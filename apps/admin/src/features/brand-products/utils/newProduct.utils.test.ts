import { describe, expect, it } from "vitest";

import type { ProductFormValues } from "../schemas/productForm.schema";
import { buildProductCreate, toNewProductFormValues } from "./newProduct.utils";

const emptyRange = { minHeightCm: "", maxHeightCm: "", minWeightKg: "", maxWeightKg: "" };

const filledValues: ProductFormValues = {
  ...toNewProductFormValues(),
  name: "Linen shirt",
  price: "2500",
  type: "shirt",
  categories: ["men", "summer"],
  sizeStandardId: "ss-1",
  sizes: [
    { standardLabelId: "l-s", label: "S", isOffered: true, stock: "4", fitRange: emptyRange },
    { standardLabelId: "l-m", label: "M", isOffered: false, stock: "0", fitRange: emptyRange },
    { standardLabelId: "l-l", label: "L", isOffered: true, stock: "0", fitRange: emptyRange },
  ],
};

describe("buildProductCreate", () => {
  it("sends only the offered sizes, as numbers, and leaves empty disclosures out", () => {
    expect(
      buildProductCreate({ values: filledValues, images: [], supportsFitRanges: true }),
    ).toEqual({
      name: "Linen shirt",
      price: 2500,
      type: "shirt",
      categories: ["men", "summer"],
      sizeStandardId: "ss-1",
      sizes: [
        { standardLabelId: "l-s", stock: 4 },
        { standardLabelId: "l-l", stock: 0 },
      ],
    });
  });

  it("includes the disclosures that were filled in", () => {
    const creation = buildProductCreate({
      values: { ...filledValues, material: "Linen", countryOfOrigin: "Nepal" },
      images: [],
      supportsFitRanges: true,
    });

    expect(creation).toMatchObject({ material: "Linen", countryOfOrigin: "Nepal" });
    expect(creation).not.toHaveProperty("description");
  });

  it("sends photos and their asset ids side by side", () => {
    const creation = buildProductCreate({
      values: filledValues,
      supportsFitRanges: true,
      images: [
        { url: "https://img.test/a.jpg", assetId: "asset-1" },
        { url: "https://img.test/b.jpg", assetId: "asset-2" },
      ],
    });

    expect(creation.imageUrls).toEqual(["https://img.test/a.jpg", "https://img.test/b.jpg"]);
    expect(creation.imageAssetIds).toEqual(["asset-1", "asset-2"]);
  });

  it("leaves out stretch and condition that do not apply", () => {
    const creation = buildProductCreate({
      values: { ...filledValues, isStretchable: true, thriftConditionRating: "GOOD" },
      images: [],
      supportsFitRanges: false,
    });

    expect(creation).not.toHaveProperty("isStretchable");
    expect(creation).not.toHaveProperty("thriftConditionRating");
  });
});
