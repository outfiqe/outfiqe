import { describe, expect, it } from "vitest";

import {
  parseProductAudience,
  PRODUCT_AUDIENCE,
  PRODUCT_AUDIENCE_VALUES,
  PRODUCT_AUDIENCES_SHOWN_FOR,
  toProductAudienceParam,
} from "./index";

describe("PRODUCT_AUDIENCES_SHOWN_FOR", () => {
  it("adds unisex pieces to the women and men filters", () => {
    expect(PRODUCT_AUDIENCES_SHOWN_FOR.WOMEN).toEqual(["WOMEN", "UNISEX"]);
    expect(PRODUCT_AUDIENCES_SHOWN_FOR.MEN).toEqual(["MEN", "UNISEX"]);
  });

  it("shows only unisex pieces for the unisex filter", () => {
    expect(PRODUCT_AUDIENCES_SHOWN_FOR.UNISEX).toEqual(["UNISEX"]);
  });
});

describe("parseProductAudience", () => {
  it.each(PRODUCT_AUDIENCE_VALUES)("reads back the address value of %s", (audience) => {
    expect(parseProductAudience(toProductAudienceParam(audience))).toBe(audience);
  });

  it("accepts the stored value too", () => {
    expect(parseProductAudience("MEN")).toBe(PRODUCT_AUDIENCE.MEN);
  });

  it.each([null, undefined, "", "kids", "womens"])("ignores %s", (value) => {
    expect(parseProductAudience(value)).toBeUndefined();
  });
});
