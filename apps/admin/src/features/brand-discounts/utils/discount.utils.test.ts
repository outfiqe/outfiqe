import { describe, expect, it } from "vitest";

import type { ProductDiscount } from "@/features/brand-products/api/brandProductsSchemas";

import type { DiscountFormValues } from "../schemas/discountForm.schema";
import {
  calculateSalePrice,
  describeDiscountSize,
  toDiscountFormValues,
  toSetDiscountBody,
  toUpdateDiscountBody,
} from "./discount.utils";

const percentDiscount: ProductDiscount = {
  id: "d-1",
  discountType: "PERCENT",
  percentBasisPoints: 2000,
  fixedAmount: null,
  startsAt: "2026-12-01T00:00:00.000Z",
  endsAt: "2026-12-31T18:14:59.999Z",
};

const percentValues: DiscountFormValues = {
  discountType: "PERCENT",
  percentOff: "25",
  amountOff: "",
  endsOn: "",
};

const fixedValues: DiscountFormValues = {
  discountType: "FIXED",
  percentOff: "20",
  amountOff: "300",
  endsOn: "",
};

describe("toDiscountFormValues", () => {
  it("starts a new sale at 20 percent with no end date", () => {
    expect(toDiscountFormValues(null)).toEqual({
      discountType: "PERCENT",
      percentOff: "20",
      amountOff: "",
      endsOn: "",
    });
  });

  it("fills the form from the running discount", () => {
    expect(toDiscountFormValues(percentDiscount)).toEqual({
      discountType: "PERCENT",
      percentOff: "20",
      amountOff: "",
      endsOn: "2026-12-31",
    });
  });

  it("fills a fixed discount's amount", () => {
    expect(
      toDiscountFormValues({
        ...percentDiscount,
        discountType: "FIXED",
        percentBasisPoints: null,
        fixedAmount: 500,
        endsAt: null,
      }),
    ).toEqual({ discountType: "FIXED", percentOff: "20", amountOff: "500", endsOn: "" });
  });
});

describe("request bodies", () => {
  it("sends percent as basis points and starts now", () => {
    const startsAt = new Date("2026-12-18T06:00:00.000Z");

    expect(toSetDiscountBody(percentValues, startsAt)).toEqual({
      discountType: "PERCENT",
      percentBasisPoints: 2500,
      startsAt: "2026-12-18T06:00:00.000Z",
      endsAt: null,
    });
  });

  it("sends a fixed amount without a percent", () => {
    expect(toUpdateDiscountBody(fixedValues)).toEqual({
      discountType: "FIXED",
      fixedAmount: 300,
      endsAt: null,
    });
  });

  it("ends the sale at the end of the chosen day", () => {
    const { endsAt } = toUpdateDiscountBody({ ...percentValues, endsOn: "2027-01-05" });

    expect(endsAt).toBe(new Date("2027-01-05T23:59:59.999").toISOString());
  });
});

describe("calculateSalePrice", () => {
  it("applies a percentage and a fixed amount to the list price", () => {
    expect(calculateSalePrice(2000, percentValues)).toBe(1500);
    expect(calculateSalePrice(2000, fixedValues)).toBe(1700);
  });

  it("never goes below the minimum price", () => {
    expect(calculateSalePrice(100, { ...fixedValues, amountOff: "500" })).toBe(1);
  });

  it("returns nothing while the amount is empty or not a number", () => {
    expect(calculateSalePrice(2000, { ...percentValues, percentOff: "" })).toBeNull();
    expect(calculateSalePrice(2000, { ...percentValues, percentOff: "abc" })).toBeNull();
  });
});

describe("describeDiscountSize", () => {
  it("names a percentage or a rupee amount", () => {
    expect(describeDiscountSize(percentDiscount)).toBe("20% off");
    expect(
      describeDiscountSize({
        ...percentDiscount,
        discountType: "FIXED",
        percentBasisPoints: null,
        fixedAmount: 1500,
      }),
    ).toBe("Rs. 1,500 off");
  });
});
