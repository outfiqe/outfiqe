import { findUsableButton } from "@test/blockedControls";
import {
  API_BASE,
  mockBrandWorkspace,
  respondWithData,
  respondWithError,
} from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { CrmUpgradePage } from "./CrmUpgradePage";

const PLAN = {
  id: "advanced",
  name: "Advanced",
  pricePerSeatPerMonth: 1500,
  minSeats: 1,
  maxSeats: 50,
  unlocksAdvancedFeatures: true,
};

const subscriptionWithStatus = (status: string) => ({
  id: "sub-1",
  organizationId: "org-1",
  plan: "advanced",
  status,
  seats: 1,
  currentPeriodEnd: "2026-01-01T00:00:00.000Z",
  cancelAtPeriodEnd: false,
});

const mockBillingOverview = (planCatalog: unknown[], subscription: unknown = null) =>
  mswServer.use(
    http.get(`${API_BASE}/crm/billing`, () =>
      respondWithData({
        subscription,
        advancedFeaturesEnabled: false,
        planCatalog,
        activeSeatCount: 1,
      }),
    ),
  );

const renderUpgradePage = (search = "") =>
  renderWithRouter(<CrmUpgradePage />, {
    path: "/crm/upgrade",
    initialEntry: `/crm/upgrade${search}`,
  });

describe("CrmUpgradePage", () => {
  beforeEach(() => {
    mockBrandWorkspace({ isSuperAdmin: true });
  });

  it("explains the CRM and lists the plans", async () => {
    mockBillingOverview([PLAN]);
    renderUpgradePage();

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
    renderUpgradePage();

    await userEvent.click(await findUsableButton("See plans and subscribe"));

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("holds back the subscribe button while the plans load", () => {
    mswServer.use(http.get(`${API_BASE}/crm/billing`, () => delay("infinite")));
    renderUpgradePage();

    expect(
      screen.queryByRole("button", { name: "See plans and subscribe" }),
    ).not.toBeInTheDocument();
  });

  it("says so when no plan is available", async () => {
    mockBillingOverview([]);
    renderUpgradePage();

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
    renderUpgradePage();

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "See plans and subscribe" }),
    ).not.toBeInTheDocument();
  });

  it("lists all seven benefits when no feature was asked for", async () => {
    mockBillingOverview([PLAN]);
    renderUpgradePage();

    await screen.findByRole("heading", { name: "Add the CRM to your workspace" });
    expect(
      within(screen.getByRole("list", { name: "What the CRM includes" })).getAllByRole("listitem"),
    ).toHaveLength(7);
  });

  it("explains the requested feature first, then the others", async () => {
    mockBillingOverview([PLAN]);
    renderUpgradePage("?feature=partners");

    expect(
      await screen.findByRole("heading", { name: "Add the CRM to open your partners" }),
    ).toBeInTheDocument();
    const [firstSectionHeading] = screen.getAllByRole("heading", { level: 2 });
    expect(firstSectionHeading).toHaveTextContent("Partners");
    const others = screen.getByRole("list", { name: "Also in the CRM" });
    expect(within(others).getAllByRole("listitem")).toHaveLength(6);
    expect(within(others).queryByRole("heading", { name: "Partners" })).not.toBeInTheDocument();
  });

  it("ignores a feature it does not know", async () => {
    mockBillingOverview([PLAN]);
    renderUpgradePage("?feature=teleport");

    expect(
      await screen.findByRole("heading", { name: "Add the CRM to your workspace" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Also in the CRM" })).not.toBeInTheDocument();
  });

  it("asks a brand whose subscription lapsed to renew", async () => {
    mockBillingOverview([PLAN], subscriptionWithStatus("CANCELED"));
    renderUpgradePage("?feature=pipeline");

    expect(
      await screen.findByRole("heading", { name: "Renew to open your sales board again" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Your CRM records are still saved/)).toBeInTheDocument();
  });

  it("treats a brand that only started checkout as new", async () => {
    mockBillingOverview([PLAN], subscriptionWithStatus("TRIALING"));
    renderUpgradePage();

    await screen.findByRole("button", { name: "See plans and subscribe" });
    expect(
      await screen.findByRole("heading", { name: "Add the CRM to your workspace" }),
    ).toBeInTheDocument();
  });

  it("shows no heading wording until it knows which to use", () => {
    mswServer.use(http.get(`${API_BASE}/crm/billing`, () => delay("infinite")));
    renderUpgradePage();

    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  });
});
