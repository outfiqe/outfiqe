import { describe, expect, it } from "vitest";

import { toNewProductFormValues } from "../utils/newProduct.utils";
import { newProductFormSchema } from "./newProductForm.schema";

const validValues = {
  ...toNewProductFormValues(),
  name: "Linen shirt",
  price: "2500",
  type: "shirt",
  categories: ["men"],
  sizeStandardId: "ss-1",
  sizes: [{ standardLabelId: "l-s", label: "S", isOffered: true, stock: "3" }],
};

const issueMessages = (overrides: Record<string, unknown>): string[] => {
  const result = newProductFormSchema.safeParse({ ...validValues, ...overrides });
  return result.success ? [] : result.error.issues.map(({ message }) => message);
};

describe("newProductFormSchema", () => {
  it("accepts a complete product", () => {
    expect(newProductFormSchema.safeParse(validValues).success).toBe(true);
  });

  it("asks for a type, a category and a size standard", () => {
    expect(issueMessages({ type: "" })).toContain("Choose a product type");
    expect(issueMessages({ categories: [] })).toContain("Choose at least one category");
    expect(issueMessages({ sizeStandardId: "" })).toContain("Choose a size standard");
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
});
