import { afterEach, describe, expect, it, vi } from "vitest";

import { readPromoDismissed, writePromoDismissed } from "./promoDismissal.utils";

describe("promo dismissal storage", () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("remembers a dismissal per organization", () => {
    writePromoDismissed("org-1");

    expect(readPromoDismissed("org-1")).toBe(true);
    expect(readPromoDismissed("org-2")).toBe(false);
  });

  it("treats the promo as not dismissed when storage cannot be read", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });

    expect(readPromoDismissed("org-1")).toBe(false);
  });

  it("does not throw when storage cannot be written", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });

    expect(() => writePromoDismissed("org-1")).not.toThrow();
  });
});
