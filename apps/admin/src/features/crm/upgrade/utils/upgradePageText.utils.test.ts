import { describe, expect, it } from "vitest";

import { hasHadCrmBefore, toUpgradePageText } from "./upgradePageText.utils";

const PAST_DATE = "2020-01-01T00:00:00.000Z";
const FUTURE_DATE = "2999-01-01T00:00:00.000Z";

describe("hasHadCrmBefore", () => {
  it.each(["ACTIVE", "PAST_DUE", "CANCELED"] as const)(
    "counts a %s subscription",
    (subscriptionStatus) => {
      expect(hasHadCrmBefore({ subscriptionStatus, trialEndsAt: null })).toBe(true);
    },
  );

  it("does not count a subscription that only reached checkout", () => {
    expect(hasHadCrmBefore({ subscriptionStatus: "TRIALING", trialEndsAt: null })).toBe(false);
  });

  it("counts a finished organization trial, and not a running one", () => {
    expect(hasHadCrmBefore({ subscriptionStatus: "TRIALING", trialEndsAt: PAST_DATE })).toBe(true);
    expect(hasHadCrmBefore({ subscriptionStatus: undefined, trialEndsAt: FUTURE_DATE })).toBe(
      false,
    );
  });
});

describe("toUpgradePageText", () => {
  it("words the heading for the feature and for a returning brand", () => {
    expect(toUpgradePageText(undefined, false).title).toBe("Add the CRM to your workspace");
    expect(toUpgradePageText("pipeline", false).title).toBe("Add the CRM to open your sales board");
    expect(toUpgradePageText("pipeline", true).title).toBe("Renew to open your sales board again");
    expect(toUpgradePageText(undefined, true).title).toBe("Renew to open your CRM again");
  });
});
