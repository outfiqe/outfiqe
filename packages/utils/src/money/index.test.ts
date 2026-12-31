import { describe, expect, it } from "vitest";

import { formatRupeeAmount, formatRupees } from "./index";

describe("formatRupees", () => {
  it("groups by thousands, never by lakh", () => {
    expect(formatRupees(100_000)).toBe("Rs. 100,000");
    expect(formatRupees(12_345_678)).toBe("Rs. 12,345,678");
  });

  it("adds no comma below one thousand", () => {
    expect(formatRupees(0)).toBe("Rs. 0");
    expect(formatRupees(999)).toBe("Rs. 999");
  });

  it("keeps the sign on a negative amount", () => {
    expect(formatRupees(-1_500)).toBe("Rs. -1,500");
  });

  it("shows at most two decimals", () => {
    expect(formatRupees(33.333)).toBe("Rs. 33.33");
  });
});

describe("formatRupeeAmount", () => {
  it("leaves out the currency for text that adds its own", () => {
    expect(formatRupeeAmount(240_000)).toBe("240,000");
  });
});
