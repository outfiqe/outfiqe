import { toDateInputValue } from "@outfiqe/utils";
import { describe, expect, it } from "vitest";

import { createDiscountFormSchema, maxFixedDiscountAmount } from "./discountForm.schema";

const LIST_PRICE = 1000;
const schema = createDiscountFormSchema(LIST_PRICE);

const check = (overrides: Record<string, string>) =>
  schema.safeParse({
    discountType: "PERCENT",
    percentOff: "20",
    amountOff: "",
    endsOn: "",
    ...overrides,
  });

const firstMessage = (result: ReturnType<typeof check>): string | undefined =>
  result.success ? undefined : result.error.issues[0]?.message;

describe("discount form schema", () => {
  it("caps a fixed discount at 70 percent of the list price", () => {
    expect(maxFixedDiscountAmount(LIST_PRICE)).toBe(700);
    expect(check({ discountType: "FIXED", amountOff: "700" }).success).toBe(true);
    expect(check({ discountType: "FIXED", amountOff: "701" }).success).toBe(false);
  });

  it("accepts percentages from 1 to 70 only", () => {
    expect(check({ percentOff: "1" }).success).toBe(true);
    expect(check({ percentOff: "70" }).success).toBe(true);
    expect(check({ percentOff: "71" }).success).toBe(false);
    expect(firstMessage(check({ percentOff: "0" }))).toBe("Enter at least 1%.");
    expect(check({ percentOff: "" }).success).toBe(false);
  });

  it("only checks the amount for the chosen type", () => {
    expect(check({ discountType: "PERCENT", amountOff: "not a number" }).success).toBe(true);
  });

  it("rejects an end date in the past and accepts today", () => {
    expect(firstMessage(check({ endsOn: "2000-01-01" }))).toBe(
      "The end date can't be in the past.",
    );
    expect(check({ endsOn: toDateInputValue() }).success).toBe(true);
  });
});
