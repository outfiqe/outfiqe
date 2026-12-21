import { API_BASE, respondWithData, respondWithError } from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http } from "msw";
import { describe, expect, it } from "vitest";

import { CrmUpgradePage } from "./CrmUpgradePage";

const PLAN = {
  id: "advanced",
  name: "Advanced",
  pricePerSeatPerMonth: 1500,
  minSeats: 1,
  maxSeats: 50,
  unlocksAdvancedFeatures: true,
};

const mockBillingOverview = (planCatalog: unknown[]) =>
  mswServer.use(
    http.get(`${API_BASE}/crm/billing`, () =>
      respondWithData({
        subscription: null,
        advancedFeaturesEnabled: false,
        planCatalog,
        activeSeatCount: 1,
      }),
    ),
  );

describe("CrmUpgradePage", () => {
  it("explains the CRM and lists the plans", async () => {
    mockBillingOverview([PLAN]);
    renderWithRouter(<CrmUpgradePage />);

    expect(
      await screen.findByRole("heading", { name: "Add the CRM to your workspace" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sales board" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Advanced" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View billing and invoices" })).toHaveAttribute(
      "href",
      "/crm/billing",
    );
  });

  it("opens the plan checkout from the primary button", async () => {
    mockBillingOverview([PLAN]);
    renderWithRouter(<CrmUpgradePage />);

    await userEvent.click(await screen.findByRole("button", { name: "See plans and subscribe" }));

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("shows a loading state while the plans load", () => {
    mswServer.use(http.get(`${API_BASE}/crm/billing`, () => delay("infinite")));
    renderWithRouter(<CrmUpgradePage />);

    expect(screen.getAllByRole("generic", { hidden: true }).length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("button", { name: "See plans and subscribe" }),
    ).not.toBeInTheDocument();
  });

  it("says so when no plan is available", async () => {
    mockBillingOverview([]);
    renderWithRouter(<CrmUpgradePage />);

    expect(await screen.findByText(/No plans are available right now/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "See plans and subscribe" }),
    ).not.toBeInTheDocument();
  });

  it("shows an error when the plans cannot be loaded", async () => {
    mswServer.use(
      http.get(`${API_BASE}/crm/billing`, () =>
        respondWithError("SERVER_ERROR", "Something went wrong.", 500),
      ),
    );
    renderWithRouter(<CrmUpgradePage />);

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "See plans and subscribe" }),
    ).not.toBeInTheDocument();
  });
});
