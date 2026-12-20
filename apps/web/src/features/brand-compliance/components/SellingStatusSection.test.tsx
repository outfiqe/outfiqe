import type { BrandComplianceOverview } from "@outfiqe/types";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SellingStatusSection } from "./SellingStatusSection";

const buildOverview = (
  selling: Partial<BrandComplianceOverview["selling"]>,
  outstandingRequirements: BrandComplianceOverview["outstandingRequirements"],
): BrandComplianceOverview => ({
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
  selling: { isEnforced: false, isHeld: false, canSell: true, blockers: [], ...selling },
  outstandingRequirements,
});

describe("SellingStatusSection", () => {
  it("says selling is on and the open steps are not required yet", () => {
    render(
      <SellingStatusSection
        overview={buildOverview({}, [
          "VERIFICATION_NOT_SUBMITTED",
          "SELLER_AGREEMENT_NOT_ACCEPTED",
        ])}
      />,
    );

    expect(screen.getByText("Selling")).toBeInTheDocument();
    expect(screen.getByText(/There's nothing to switch on here/)).toBeInTheDocument();
    expect(screen.getByText(/These aren't required yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add your business details" })).toHaveAttribute(
      "href",
      "#business-details",
    );
    expect(screen.getByRole("link", { name: "Accept the seller agreement" })).toHaveAttribute(
      "href",
      "#seller-agreement",
    );
  });

  it("asks the brand to finish the steps to keep selling once they are required", () => {
    render(
      <SellingStatusSection
        overview={buildOverview({ isEnforced: true }, ["VERIFICATION_AWAITING_REVIEW"])}
      />,
    );

    expect(screen.getByText("Finish these steps to keep selling.")).toBeInTheDocument();
  });

  it("shows a paused badge and the blocker when selling is stopped", () => {
    render(
      <SellingStatusSection
        overview={buildOverview(
          { isEnforced: true, canSell: false, blockers: ["REQUIREMENTS_OUTSTANDING"] },
          ["VERIFICATION_REJECTED"],
        )}
      />,
    );

    expect(screen.getByText("Selling paused")).toBeInTheDocument();
    expect(screen.getByText("Your products can't be sold right now.")).toBeInTheDocument();
    expect(screen.getByText("Finish these steps to start selling again.")).toBeInTheDocument();
  });

  it("confirms when every step is done", () => {
    render(<SellingStatusSection overview={buildOverview({}, [])} />);

    expect(screen.getByText("All steps are done.")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
