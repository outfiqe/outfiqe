import { describe, expect, it } from "vitest";

import { BAG_CODE_KIND, readBagCode } from "./bagCode.utils";

describe("readBagCode", () => {
  it("tells a sticker from a pickup code, tidying what was typed", () => {
    expect(readBagCode("abcd efgh-jk")).toEqual({
      code: "ABCDEFGHJK",
      kind: BAG_CODE_KIND.STICKER,
    });
    expect(readBagCode("7k2m-9qab")).toEqual({ code: "7K2M9QAB", kind: BAG_CODE_KIND.PICKUP });
  });

  it("does not guess at anything else", () => {
    expect(readBagCode("OFQ7K2M9QAB").kind).toBe(BAG_CODE_KIND.UNKNOWN);
    expect(readBagCode("NOPE").kind).toBe(BAG_CODE_KIND.UNKNOWN);
  });
});
