import { describe, expect, it } from "vitest";

import { readClosureBlockers } from "./closureBlockers";

describe("readClosureBlockers", () => {
  it("puts each known reason in plain language and skips the rest", () => {
    expect(readClosureBlockers({ reasons: ["OPEN_ORDERS", "SOMETHING_ELSE", 3] })).toEqual([
      {
        reason: "OPEN_ORDERS",
        message: "You have orders that haven't been delivered or cancelled yet.",
        link: null,
      },
    ]);
  });

  it("says that a recent delivery has to leave its return window first", () => {
    const [recentDeliveries] = readClosureBlockers({ reasons: ["RECENT_DELIVERIES"] });
    expect(recentDeliveries?.message).toBe(
      "An order reached you in the last 7 days. You can close your account once its return window has passed.",
    );
  });

  it.each([
    ["EARNINGS_PENDING", "/earnings"],
    ["WITHDRAWAL_IN_PROGRESS", "/withdraw"],
    ["BALANCE_TO_WITHDRAW", "/withdraw"],
    ["BANK_ACCOUNT_NEEDED", "/withdraw"],
    ["ACTIVE_DELIVERY_TASKS", "/rider"],
  ])("sends someone blocked by %s to %s", (reason, href) => {
    const [blocker] = readClosureBlockers({ reasons: [reason] });
    expect(blocker?.link?.href).toBe(href);
  });

  it.each([undefined, null, "reasons", {}, { reasons: "OPEN_ORDERS" }])(
    "reads nothing from %o",
    (details) => {
      expect(readClosureBlockers(details)).toEqual([]);
    },
  );
});
