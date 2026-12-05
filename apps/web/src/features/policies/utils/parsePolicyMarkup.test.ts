import { describe, expect, it } from "vitest";

import { parsePolicyMarkup } from "./parsePolicyMarkup";

describe("parsePolicyMarkup", () => {
  it("splits headings, bullet lists and paragraphs", () => {
    const body = "## Title\nFirst line\nsecond line\n\n- one\n- two\nAfter the list";

    expect(parsePolicyMarkup(body)).toEqual([
      { kind: "heading", text: "Title" },
      { kind: "paragraph", text: "First line second line" },
      { kind: "list", entries: ["one", "two"] },
      { kind: "paragraph", text: "After the list" },
    ]);
  });

  it("keeps markup-looking input as plain text", () => {
    expect(parsePolicyMarkup("<script>alert(1)</script>")).toEqual([
      { kind: "paragraph", text: "<script>alert(1)</script>" },
    ]);
  });

  it("returns nothing for an empty body", () => {
    expect(parsePolicyMarkup("\n\n")).toEqual([]);
  });
});
