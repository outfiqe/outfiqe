import type { BrandComplianceOverview } from "@outfiqe/types";
import { describe, expect, it } from "vitest";

import { needsComplianceAttention } from "./needsComplianceAttention";

const quietOverview: BrandComplianceOverview = {
  brand: { id: "brand-1", name: "Sample" },
  account: {
    status: "ACTIVE",
    suspendedAt: null,
    suspensionReason: null,
    suspensionExpiresAt: null,
  },
  verification: null,
  documents: [],
  agreement: { pendingDocument: null, history: [] },
  commission: { rule: null, exemptions: [] },
  settlement: { holdDays: 7 },
  selling: { isEnforced: false, isHeld: false, canSell: true, blockers: [] },
  outstandingRequirements: ["VERIFICATION_NOT_SUBMITTED"],
};

describe("needsComplianceAttention", () => {
  it("stays quiet while nothing is enforced or published", () => {
    expect(needsComplianceAttention(quietOverview)).toBe(false);
  });

  it("speaks up once the selling requirements are on", () => {
    const enforced = {
      ...quietOverview,
      selling: { ...quietOverview.selling, isEnforced: true },
    };

    expect(needsComplianceAttention(enforced)).toBe(true);
  });
});
