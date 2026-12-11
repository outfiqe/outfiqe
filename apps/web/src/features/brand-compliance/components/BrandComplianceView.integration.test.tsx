import type { BrandComplianceOverview } from "@outfiqe/types";
import { mswServer } from "@test/integration/msw/server";
import { createQueryClientWrapper } from "@test/integration/queryClientWrapper";
import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { BrandComplianceView } from "./BrandComplianceView";

vi.mock("@/features/auth", () => ({
  useAuth: () => ({ state: { user: { id: "user-1" } }, isBrandOwner: true }),
}));

const overview: BrandComplianceOverview = {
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

describe("BrandComplianceView", () => {
  it("shows the requirements and empty states of a brand that has sent nothing", async () => {
    mswServer.use(
      http.get("/api/brand-compliance/me", () =>
        HttpResponse.json({ success: true, message: "Done.", data: overview }),
      ),
    );
    render(<BrandComplianceView />, { wrapper: createQueryClientWrapper() });

    expect(await screen.findByText("Add your business details")).toBeInTheDocument();
    expect(screen.getByText("No documents uploaded yet.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send for verification" })).toBeInTheDocument();
  });

  it("offers a retry when the overview cannot be loaded", async () => {
    mswServer.use(
      http.get("/api/brand-compliance/me", () => new HttpResponse(null, { status: 500 })),
    );
    render(<BrandComplianceView />, { wrapper: createQueryClientWrapper() });

    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
