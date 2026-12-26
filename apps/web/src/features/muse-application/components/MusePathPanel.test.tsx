import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { MuseEligibility } from "../api/museApplicationSchemas";
import { MusePathPanel } from "./MusePathPanel";

const buildEligibility = (
  overrides: Partial<MuseEligibility["criteria"]> = {},
): MuseEligibility => ({
  isEligible: false,
  isInvited: false,
  inviteExpiresAt: null,
  isAlreadyMuse: false,
  audienceMet: false,
  criteria: {
    followers: { current: 120, required: 500, met: false },
    qualifiedViews: { current: 3200, required: 10000, windowDays: 30, met: false },
    accountAge: { currentDays: 12, requiredDays: 30, met: false },
    activeWeeks: { current: 2, required: 4, windowWeeks: 8, met: false },
    cleanRecord: { met: true, restrictedUntil: null, lastViolationAt: null },
    ...overrides,
  },
});

describe("MusePathPanel", () => {
  it("shows followers and qualified views as two progress bars and says either one is enough", () => {
    render(<MusePathPanel eligibility={buildEligibility()} />);

    expect(screen.getByText("Reach either one. You don't need both.")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Followers" })).toHaveAttribute(
      "aria-valuenow",
      "120",
    );
    expect(
      screen.getByRole("progressbar", { name: "Qualified views in the last 30 days" }),
    ).toHaveAttribute("aria-valuemax", "10000");
    expect(screen.getByText("3,200 of 10,000")).toBeInTheDocument();
  });

  it("states how many of the recent weeks the member posted in and how many they need", () => {
    render(<MusePathPanel eligibility={buildEligibility()} />);

    expect(screen.getByText("Posted in 2 of the last 8 weeks. You need 4.")).toBeInTheDocument();
  });

  it("marks met and unmet criteria with text, not colour alone", () => {
    render(
      <MusePathPanel
        eligibility={buildEligibility({
          followers: { current: 800, required: 500, met: true },
        })}
      />,
    );

    const audience = screen.getByRole("heading", { name: "Audience" }).closest("li");
    const accountAge = screen.getByRole("heading", { name: "Account age" }).closest("li");
    const cleanRecord = screen.getByRole("heading", { name: "Clean record" }).closest("li");
    expect(within(accountAge as HTMLElement).getByText("Not yet")).toBeInTheDocument();
    expect(within(cleanRecord as HTMLElement).getByText("Done")).toBeInTheDocument();
    expect(within(audience as HTMLElement).getByText("800 of 500 (done)")).toBeInTheDocument();
  });

  it("never lets a progress bar exceed its goal", () => {
    render(
      <MusePathPanel
        eligibility={buildEligibility({ followers: { current: 800, required: 500, met: true } })}
      />,
    );

    expect(screen.getByRole("progressbar", { name: "Followers" })).toHaveAttribute(
      "aria-valuenow",
      "500",
    );
  });

  it("explains an unclean record with the restriction date", () => {
    render(
      <MusePathPanel
        eligibility={buildEligibility({
          cleanRecord: {
            met: false,
            restrictedUntil: "2027-01-10T00:00:00.000Z",
            lastViolationAt: null,
          },
        })}
      />,
    );

    expect(
      screen.getByText("Your account is restricted until 10 January 2027."),
    ).toBeInTheDocument();
  });

  it("explains an unclean record caused by a recent violation", () => {
    render(
      <MusePathPanel
        eligibility={buildEligibility({
          cleanRecord: {
            met: false,
            restrictedUntil: null,
            lastViolationAt: "2026-12-01T00:00:00.000Z",
          },
        })}
      />,
    );

    expect(screen.getByText(/A violation on 1 December 2026/)).toBeInTheDocument();
  });

  it("congratulates an eligible member instead of listing what is missing", () => {
    render(<MusePathPanel eligibility={{ ...buildEligibility(), isEligible: true }} />);

    expect(screen.getByText("You've reached every requirement.")).toBeInTheDocument();
  });
});
