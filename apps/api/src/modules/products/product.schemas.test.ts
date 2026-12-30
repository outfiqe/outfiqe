import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  bulkUpdateProductAudienceSchema,
  createProductSchema,
  listPublicProductsQuerySchema,
  updateProductSchema,
} from "./product.schemas.js";

const BULK_LIMIT = 50;

const createBody = {
  name: "Audience Jacket",
  price: 3_200,
  type: "tops",
  categories: ["casual"],
  sizeStandardId: randomUUID(),
  sizes: [{ standardLabelId: randomUUID(), stock: 1 }],
};

const productIds = (count: number): string[] => Array.from({ length: count }, () => randomUUID());

describe("product audience on create and update", () => {
  it("requires an audience to create a product", () => {
    expect(createProductSchema.safeParse(createBody).success).toBe(false);
    expect(createProductSchema.safeParse({ ...createBody, audience: "WOMEN" }).success).toBe(true);
  });

  it("lets an update leave the audience out but never remove it", () => {
    expect(updateProductSchema.safeParse({}).success).toBe(true);
    expect(updateProductSchema.safeParse({ audience: "MEN" }).success).toBe(true);
    expect(updateProductSchema.safeParse({ audience: null }).success).toBe(false);
  });
});

describe("audience browse filter", () => {
  it.each([
    ["women", "WOMEN"],
    ["men", "MEN"],
    ["unisex", "UNISEX"],
  ])("reads %s as %s", (param, audience) => {
    expect(listPublicProductsQuerySchema.parse({ audience: param }).audience).toBe(audience);
  });

  it("refuses a value outside the lowercase list", () => {
    expect(listPublicProductsQuerySchema.safeParse({ audience: "kids" }).success).toBe(false);
    expect(listPublicProductsQuerySchema.safeParse({ audience: "WOMEN" }).success).toBe(false);
  });
});

describe("bulk audience update", () => {
  const parse = (ids: string[]) =>
    bulkUpdateProductAudienceSchema.safeParse({ productIds: ids, audience: "UNISEX" }).success;

  it("takes between one and fifty different products", () => {
    const repeatedId = randomUUID();

    expect(parse(productIds(1))).toBe(true);
    expect(parse(productIds(BULK_LIMIT))).toBe(true);
    expect(parse([])).toBe(false);
    expect(parse(productIds(BULK_LIMIT + 1))).toBe(false);
    expect(parse([repeatedId, repeatedId])).toBe(false);
  });
});
