import { describe, expect, it } from "vitest";

import { omitBlankDetails, omitUnchangedBlankDetails } from "./productDisclosure.schema";

describe("product detail payloads", () => {
  it("leaves blank details out of a new product", () => {
    expect(omitBlankDetails({ material: "", countryOfOrigin: "Nepal" })).toEqual({
      countryOfOrigin: "Nepal",
    });
  });

  it("sends a blank detail only when it clears a saved value", () => {
    expect(
      omitUnchangedBlankDetails({ material: "", warrantyTerms: "" }, { material: "Linen" }),
    ).toEqual({ material: "" });
  });
});
