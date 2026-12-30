import { describe, expect, it } from "vitest";

import { toNewProductFormValues } from "../utils/newProduct.utils";
import { buildProductFormSchema } from "./productForm.schema";

const emptyRange = { minHeightCm: "", maxHeightCm: "", minWeightKg: "", maxWeightKg: "" };

const newProductFormSchema = buildProductFormSchema({
  savedType: null,
  fitTypeSlugs: new Set(["shirt"]),
});

const validValues = {
  ...toNewProductFormValues(),
  name: "Linen shirt",
  price: "2500",
  type: "shirt",
  audience: "MEN",
  categories: ["men"],
  sizeStandardId: "ss-1",
  sizes: [
    { standardLabelId: "l-s", label: "S", isOffered: true, stock: "3", fitRange: emptyRange },
  ],
};

const issueMessages = (overrides: Record<string, unknown>): string[] => {
  const result = newProductFormSchema.safeParse({ ...validValues, ...overrides });
  return result.success ? [] : result.error.issues.map(({ message }) => message);
};

describe("buildProductFormSchema", () => {
  it("accepts a complete product", () => {
    expect(newProductFormSchema.safeParse(validValues).success).toBe(true);
  });

  it("asks for a type, a category and a size standard", () => {
    expect(issueMessages({ type: "" })).toContain("Choose a product type");
    expect(issueMessages({ categories: [] })).toContain("Choose at least one category");
    expect(issueMessages({ sizeStandardId: "" })).toContain("Choose a size standard");
  });

  it("asks who a new product is for but lets an older unlabelled one be saved", () => {
    expect(issueMessages({ audience: "" })).toContain("Choose who it's for");

    const savedProductSchema = buildProductFormSchema({
      savedType: "shirt",
      fitTypeSlugs: new Set(["shirt"]),
    });
    expect(savedProductSchema.safeParse({ ...validValues, audience: "" }).success).toBe(true);
  });

  it("asks for at least one offered size", () => {
    expect(issueMessages({ sizes: [{ ...validValues.sizes[0], isOffered: false }] })).toContain(
      "Offer at least one size",
    );
  });

  it("checks the stock of offered sizes only", () => {
    expect(issueMessages({ sizes: [{ ...validValues.sizes[0], stock: "x" }] })).not.toHaveLength(0);
    expect(
      issueMessages({ sizes: [{ ...validValues.sizes[0], isOffered: false, stock: "x" }] }),
    ).toContain("Offer at least one size");
    expect(issueMessages({ sizes: [{ ...validValues.sizes[0], stock: "100001" }] })).toContain(
      "Use a number up to 100,000.",
    );
  });

  it("asks for a condition and notes on a secondhand piece", () => {
    expect(issueMessages({ isThrift: true })).toEqual([
      "Choose a condition",
      "Describe the condition in at least 3 characters",
    ]);
    expect(
      issueMessages({
        isThrift: true,
        thriftConditionRating: "GOOD",
        thriftConditionNotes: "Small mark",
      }),
    ).toEqual([]);
  });

  it("checks fit ranges only for types that take a size chart", () => {
    const sizes = [{ ...validValues.sizes[0], fitRange: { ...emptyRange, minHeightCm: "160" } }];

    expect(issueMessages({ sizes })).toEqual([
      "Fill in all four numbers, or leave them all empty.",
    ]);
    expect(issueMessages({ sizes, type: "bag" })).toEqual([]);
  });

  it("needs no size standard while the saved type stays the same", () => {
    const editSchema = buildProductFormSchema({ savedType: "shirt", fitTypeSlugs: new Set() });
    const unsized = { ...validValues, sizeStandardId: "", sizes: [] };

    expect(editSchema.safeParse(unsized).success).toBe(true);
    expect(editSchema.safeParse({ ...unsized, type: "bag" }).success).toBe(false);
  });
});
