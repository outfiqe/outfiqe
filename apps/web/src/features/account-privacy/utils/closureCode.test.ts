import { describe, expect, it } from "vitest";

import { isClosureCodeErrorCode } from "./closureCode";

describe("isClosureCodeErrorCode", () => {
  it("recognises the code errors and nothing else", () => {
    expect(isClosureCodeErrorCode("CLOSURE_CODE_INVALID")).toBe(true);
    expect(isClosureCodeErrorCode("CLOSURE_BLOCKED")).toBe(false);
    expect(isClosureCodeErrorCode(undefined)).toBe(false);
  });
});
