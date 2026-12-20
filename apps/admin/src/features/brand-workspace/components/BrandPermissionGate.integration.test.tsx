import { mockBrandWorkspace } from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { BRAND_PERMISSION } from "../constants/brandPermission.constants";
import { BrandPermissionGate } from "./BrandPermissionGate";

const renderGate = () =>
  renderWithRouter(
    <BrandPermissionGate permission={BRAND_PERMISSION.PRODUCTS_VIEW}>
      <p>Products page</p>
    </BrandPermissionGate>,
    { path: "/brand/products" },
  );

describe("BrandPermissionGate", () => {
  it("shows the page to a member whose role holds the permission", async () => {
    mockBrandWorkspace({ permissionKeys: [BRAND_PERMISSION.PRODUCTS_VIEW] });
    renderGate();

    expect(await screen.findByText("Products page")).toBeInTheDocument();
  });

  it("shows the page to the workspace owner whatever the permission list says", async () => {
    mockBrandWorkspace({ isSuperAdmin: true });
    renderGate();

    expect(await screen.findByText("Products page")).toBeInTheDocument();
  });

  it("explains that the role lacks access instead of showing the page", async () => {
    mockBrandWorkspace({ permissionKeys: [BRAND_PERMISSION.ORDERS_VIEW] });
    renderGate();

    expect(
      await screen.findByRole("heading", { name: "You don't have access to this page" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Ask the brand owner to update your role/)).toBeInTheDocument();
    expect(screen.queryByText("Products page")).not.toBeInTheDocument();
  });

  it("says the page belongs to brand workspaces when the organization has no brand", async () => {
    mockBrandWorkspace({ isSuperAdmin: true, linkedBrandId: null });
    renderGate();

    expect(
      await screen.findByText("This page is only available inside a brand's workspace."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Products page")).not.toBeInTheDocument();
  });

  it("says the brand owner hasn't taken over yet instead of showing permission errors", async () => {
    mockBrandWorkspace({ isSuperAdmin: true, isAwaitingBrandOwner: true });
    renderGate();

    expect(
      await screen.findByText(
        "This workspace doesn't have its brand owner yet. Brand pages open once the owner accepts the hand-off.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Products page")).not.toBeInTheDocument();
  });

  it("shows a loading state while the access is being checked", async () => {
    mswServer.use(http.get("http://localhost:3000/api/crm/organization", () => delay("infinite")));
    renderGate();

    expect(await screen.findByText("Loading page")).toBeInTheDocument();
    expect(screen.queryByText("Products page")).not.toBeInTheDocument();
  });

  it("shows a banner when the access could not be checked", async () => {
    mswServer.use(
      http.get("http://localhost:3000/api/crm/organization", () =>
        HttpResponse.json({ success: false, message: "Down" }, { status: 400 }),
      ),
    );
    renderGate();

    expect(
      await screen.findByText("We couldn't check your access right now. Please try again."),
    ).toBeInTheDocument();
  });
});
