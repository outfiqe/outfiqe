import { mswServer } from "@test/integration/msw/server";
import { grantOnlyPlatformPermissions } from "@test/platformPermissionsMock";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { SellingRequirementsPage } from "./SellingRequirementsPage";

const ENFORCEMENT_URL = "http://localhost:3000/api/platform/brand-compliance/enforcement";

const readiness = {
  isEnforced: false,
  isSellerAgreementPublished: true,
  activeBrandCount: 5,
  activeBrandsNotMeetingRequirementsCount: 3,
  heldActiveBrandCount: 0,
};

const useReadinessHandler = (overrides: Partial<typeof readiness> = {}) =>
  mswServer.use(
    http.get(ENFORCEMENT_URL, () =>
      HttpResponse.json({ success: true, data: { ...readiness, ...overrides } }),
    ),
  );

const renderPage = () =>
  renderWithRouter(<SellingRequirementsPage />, { path: "/compliance/selling-requirements" });

describe("SellingRequirementsPage", () => {
  it("states how many brands would be held before turning the requirements on", async () => {
    let changeBody: unknown;
    useReadinessHandler();
    mswServer.use(
      http.put(ENFORCEMENT_URL, async ({ request }) => {
        changeBody = await request.json();
        return HttpResponse.json({ success: true, data: { ...readiness, isEnforced: true } });
      }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("switch"));
    expect(screen.getByText(/3 brands will be held/)).toBeInTheDocument();
    expect(changeBody).toBeUndefined();

    await userEvent.click(screen.getByRole("button", { name: "Turn on" }));
    await waitFor(() => expect(changeBody).toEqual({ enforced: true }));
  });

  it("can't be turned on without a published seller agreement", async () => {
    useReadinessHandler({ isSellerAgreementPublished: false });
    renderPage();

    expect(await screen.findByRole("switch")).toBeDisabled();
    expect(
      screen.getByText("Publish a seller agreement before turning this on."),
    ).toBeInTheDocument();
  });

  it("is read only without the manage permission", async () => {
    grantOnlyPlatformPermissions("platform:compliance:read");
    useReadinessHandler();
    renderPage();

    expect(await screen.findByRole("switch")).toBeDisabled();
  });
});
