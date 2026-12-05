import { describe, expect, it } from "vitest";

import { readClosureBlockerMessages } from "./closureBlockers";

describe("readClosureBlockerMessages", () => {
  it("puts each known reason in plain language and skips the rest", () => {
    expect(readClosureBlockerMessages({ reasons: ["OPEN_ORDERS", "SOMETHING_ELSE", 3] })).toEqual([
      "You have orders that haven't been delivered or cancelled yet.",
    ]);
  });

  it.each([undefined, null, "reasons", {}, { reasons: "OPEN_ORDERS" }])(
    "reads nothing from %o",
    (details) => {
      expect(readClosureBlockerMessages(details)).toEqual([]);
    },
  );
});
