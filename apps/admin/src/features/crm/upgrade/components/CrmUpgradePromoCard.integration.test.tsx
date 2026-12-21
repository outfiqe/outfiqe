import { mockBrandWorkspace } from "@test/brandWorkspaceMock";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { useCrmPermissions } from "../../hooks/useCrmPermissions";
import { writePromoDismissed } from "../utils/promoDismissal.utils";
import { CrmUpgradePromoCard } from "./CrmUpgradePromoCard";

const PROMO_HEADING = "See repeat customers and follow up on sales";

const OrganizationLoadedProbe = () => {
  const { organization } = useCrmPermissions();
  return organization ? <p>Organization loaded</p> : null;
};

const renderPromoCard = () =>
  renderWithRouter(
    <>
      <CrmUpgradePromoCard />
      <OrganizationLoadedProbe />
    </>,
  );

describe("CrmUpgradePromoCard", () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it("offers the CRM to the owner of a brand workspace whose add-on is not active", async () => {
    mockBrandWorkspace({ isSuperAdmin: true });
    renderPromoCard();

    expect(await screen.findByRole("heading", { name: PROMO_HEADING })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Learn more" })).toHaveAttribute(
      "href",
      "/crm/upgrade",
    );
  });

  it("hides the card when dismissed", async () => {
    mockBrandWorkspace({ isSuperAdmin: true });
    renderPromoCard();

    await userEvent.click(await screen.findByRole("button", { name: "Dismiss" }));

    expect(screen.queryByRole("heading", { name: PROMO_HEADING })).not.toBeInTheDocument();
  });

  it("stays hidden for an organization whose owner dismissed it before", async () => {
    writePromoDismissed("org-1");
    mockBrandWorkspace({ isSuperAdmin: true });
    renderPromoCard();

    await screen.findByText("Organization loaded");
    expect(screen.queryByRole("heading", { name: PROMO_HEADING })).not.toBeInTheDocument();
  });

  it.each([
    ["staff", { isSuperAdmin: false }],
    ["an active add-on", { isSuperAdmin: true, advancedFeaturesEnabled: true }],
    ["a workspace that is not linked to a brand", { isSuperAdmin: true, linkedBrandId: null }],
  ])("is not shown for %s", async (_scenario, workspace) => {
    mockBrandWorkspace(workspace);
    renderPromoCard();

    await screen.findByText("Organization loaded");
    expect(screen.queryByRole("heading", { name: PROMO_HEADING })).not.toBeInTheDocument();
  });
});
