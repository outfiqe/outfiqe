import { describe, expect, it } from "vitest";

import { readClosureBlockerMessages } from "./closureBlockers";

describe("readClosureBlockerMessages", () => {
  it("puts each known reason in plain language and skips the rest", () => {
    expect(readClosureBlockerMessages({ reasons: ["OPEN_ORDERS", "SOMETHING_ELSE", 3] })).toEqual([
      "You have orders that haven't been delivered or cancelled yet.",
    ]);
  });

  it("says that a recent delivery has to leave its return window first", () => {
    expect(readClosureBlockerMessages({ reasons: ["RECENT_DELIVERIES"] })).toEqual([
      "An order reached you in the last 7 days. You can close your account once its return window has passed.",
    ]);
  });

  it.each([undefined, null, "reasons", {}, { reasons: "OPEN_ORDERS" }])(
    "reads nothing from %o",
    (details) => {
      expect(readClosureBlockerMessages(details)).toEqual([]);
    },
  );
});
