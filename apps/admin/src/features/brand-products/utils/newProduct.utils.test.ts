import { describe, expect, it } from "vitest";

import type { NewProductFormValues } from "../schemas/newProductForm.schema";
import { buildProductCreate, toNewProductFormValues, toSizeRows } from "./newProduct.utils";

const filledValues: NewProductFormValues = {
  ...toNewProductFormValues(),
  name: "Linen shirt",
  price: "2500",
  type: "shirt",
  categories: ["men", "summer"],
  sizeStandardId: "ss-1",
  sizes: [
    { standardLabelId: "l-s", label: "S", isOffered: true, stock: "4" },
    { standardLabelId: "l-m", label: "M", isOffered: false, stock: "0" },
    { standardLabelId: "l-l", label: "L", isOffered: true, stock: "0" },
  ],
};

describe("toSizeRows", () => {
  it("offers every size of the standard with no stock yet", () => {
    expect(
      toSizeRows({
        id: "ss-1",
        name: "Tops",
        labels: [
          { id: "l-s", label: "S" },
          { id: "l-m", label: "M" },
        ],
      }),
    ).toEqual([
      { standardLabelId: "l-s", label: "S", isOffered: true, stock: "0" },
      { standardLabelId: "l-m", label: "M", isOffered: true, stock: "0" },
    ]);
  });

  it("gives no rows before a standard is chosen", () => {
    expect(toSizeRows(undefined)).toEqual([]);
  });
});

describe("buildProductCreate", () => {
  it("sends only the offered sizes, as numbers, and leaves empty disclosures out", () => {
    expect(buildProductCreate({ values: filledValues, images: [] })).toEqual({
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
    });

    expect(creation).toMatchObject({ material: "Linen", countryOfOrigin: "Nepal" });
    expect(creation).not.toHaveProperty("description");
  });

  it("sends photos and their asset ids side by side", () => {
    const creation = buildProductCreate({
      values: filledValues,
      images: [
        { url: "https://img.test/a.jpg", assetId: "asset-1" },
        { url: "https://img.test/b.jpg", assetId: "asset-2" },
      ],
    });

    expect(creation.imageUrls).toEqual(["https://img.test/a.jpg", "https://img.test/b.jpg"]);
    expect(creation.imageAssetIds).toEqual(["asset-1", "asset-2"]);
  });
});
