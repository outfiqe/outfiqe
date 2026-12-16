import { describe, expect, it } from "vitest";

import { isBankDetailsCodeErrorCode } from "./bankDetailsCode";

describe("isBankDetailsCodeErrorCode", () => {
  it("recognises the code errors and nothing else", () => {
    expect(isBankDetailsCodeErrorCode("BANK_DETAILS_CODE_INVALID")).toBe(true);
    expect(isBankDetailsCodeErrorCode("BANK_QR_NOT_FOUND")).toBe(false);
    expect(isBankDetailsCodeErrorCode(undefined)).toBe(false);
  });
});
