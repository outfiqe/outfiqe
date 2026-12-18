import { describe, expect, it } from "vitest";

import { maskEmailAddress } from "./email-mask.utils.js";

describe("maskEmailAddress", () => {
  it("keeps the first character of the local part and the domain", () => {
    expect(maskEmailAddress("amara.k@example.com")).toBe("a***@example.com");
  });

  it("masks a single-character local part without revealing more", () => {
    expect(maskEmailAddress("a@example.com")).toBe("a***@example.com");
  });

  it("masks using the last separator when the local part contains one", () => {
    expect(maskEmailAddress('"a@b"@example.com')).toBe('"***@example.com');
  });

  it.each(["", "no-separator", "@example.com", "name@"])(
    "returns a placeholder for malformed input %j",
    (malformedAddress) => {
      expect(maskEmailAddress(malformedAddress)).toBe("[invalid email]");
    },
  );
});
