import { Toaster } from "@outfiqe/design-system";
import { mswServer } from "@test/integration/msw/server";
import { grantOnlyPlatformPermissions } from "@test/platformPermissionsMock";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { OrganizationsPage } from "./OrganizationsPage";

const API_BASE = "http://localhost:3000/api";

const organizationListItem = (
  overrides: Partial<{ id: string; name: string; ownerHandoff: unknown }>,
) => ({
  id: "org-1",
  name: "Aamo Studio",
  subdomain: "aamo",
  plan: "trial",
  linkedBrandId: "brand-1",
  linkedBrandName: "Aamo",
  memberCount: 1,
  ownerName: "Outfiqe Admin",
  subscriptionStatus: null,
  lastCrmActivityAt: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  ownerHandoff: null,
  ...overrides,
});

const mockOrganizationList = (organizations: unknown[]) =>
  mswServer.use(
    http.get(`${API_BASE}/crm/organizations`, () =>
      HttpResponse.json({ success: true, data: { organizations, nextCursor: null } }),
    ),
  );

const renderOrganizationsPage = () =>
  renderWithRouter(
    <>
      <OrganizationsPage />
      <Toaster />
    </>,
  );

describe("organization owner hand-off", () => {
  it("shows a badge per stuck status and nothing for a finished hand-off", async () => {
    mockOrganizationList([
      organizationListItem({
        id: "org-awaiting",
        name: "Awaiting Co",
        ownerHandoff: {
          status: "AWAITING_OWNER",
          expiresAt: "2026-12-25T00:00:00.000Z",
          ownerName: "Ava",
        },
      }),
      organizationListItem({
        id: "org-expired",
        name: "Expired Co",
        ownerHandoff: { status: "HANDOFF_EXPIRED", expiresAt: null, ownerName: "Ava" },
      }),
      organizationListItem({
        id: "org-never",
        name: "Never Co",
        ownerHandoff: { status: "NO_OWNER_INVITED", expiresAt: null, ownerName: null },
      }),
      organizationListItem({ id: "org-done", name: "Done Co" }),
    ]);

    renderOrganizationsPage();

    expect(await screen.findByText(/Waiting for owner · expires/)).toBeInTheDocument();
    expect(screen.getByText("Hand-off expired")).toBeInTheDocument();
    expect(screen.getByText("No owner yet")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Send to owner" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Resend" })).toHaveLength(1);
    expect(screen.getAllByText(/Waiting for owner|Hand-off expired|No owner yet/)).toHaveLength(3);
  });

  it("hides the send action from staff who cannot manage organizations", async () => {
    grantOnlyPlatformPermissions("platform:organizations:read");
    mockOrganizationList([
      organizationListItem({
        ownerHandoff: { status: "NO_OWNER_INVITED", expiresAt: null, ownerName: null },
      }),
    ]);

    renderOrganizationsPage();

    expect(await screen.findByText("No owner yet")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send to owner" })).not.toBeInTheDocument();
  });

  it("confirms, sends to the owner, refreshes the list and shows a success message", async () => {
    let sentToOrganizationId: string | undefined;
    let hasSent = false;
    mswServer.use(
      http.get(`${API_BASE}/crm/organizations`, () =>
        HttpResponse.json({
          success: true,
          data: {
            organizations: [
              organizationListItem({
                ownerHandoff: hasSent
                  ? {
                      status: "AWAITING_OWNER",
                      expiresAt: "2026-12-26T00:00:00.000Z",
                      ownerName: "Ava",
                    }
                  : { status: "HANDOFF_EXPIRED", expiresAt: null, ownerName: "Ava" },
              }),
            ],
            nextCursor: null,
          },
        }),
      ),
      http.post(`${API_BASE}/crm/organizations/:organizationId/owner-handoff`, ({ params }) => {
        sentToOrganizationId = String(params.organizationId);
        hasSent = true;
        return HttpResponse.json({
          success: true,
          data: organizationListItem({
            ownerHandoff: {
              status: "AWAITING_OWNER",
              expiresAt: "2026-12-26T00:00:00.000Z",
              ownerName: "Ava",
            },
          }),
        });
      }),
    );

    renderOrganizationsPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Send to owner" }));
    const dialog = await screen.findByRole("dialog");
    expect(sentToOrganizationId).toBeUndefined();
    await user.click(within(dialog).getByRole("button", { name: "Send to owner" }));

    await waitFor(() => expect(sentToOrganizationId).toBe("org-1"));
    expect(await screen.findByText("Sent Aamo Studio to its brand owner.")).toBeInTheDocument();
    expect(await screen.findByText(/Waiting for owner · expires/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Resend" })).toBeInTheDocument();
  });

  it("explains that the brand has no owner account when sending is refused", async () => {
    mockOrganizationList([
      organizationListItem({
        ownerHandoff: { status: "NO_OWNER_INVITED", expiresAt: null, ownerName: null },
      }),
    ]);
    mswServer.use(
      http.post(
        `${API_BASE}/crm/organizations/:organizationId/owner-handoff`,
        () =>
          new HttpResponse(
            JSON.stringify({
              success: false,
              message: "This brand has no owner account to invite.",
              code: "BRAND_HAS_NO_OWNER",
            }),
            { status: 409 },
          ),
      ),
    );

    renderOrganizationsPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Send to owner" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Send to owner" }));

    expect(
      await within(dialog).findByText("This brand has no owner account yet."),
    ).toBeInTheDocument();
  });

  it("shows the server message for any other failure and lets the admin cancel", async () => {
    mockOrganizationList([
      organizationListItem({
        ownerHandoff: { status: "NO_OWNER_INVITED", expiresAt: null, ownerName: null },
      }),
    ]);
    mswServer.use(
      http.post(
        `${API_BASE}/crm/organizations/:organizationId/owner-handoff`,
        () =>
          new HttpResponse(
            JSON.stringify({
              success: false,
              message:
                "This workspace is already handed to its owner, or isn't a brand's workspace.",
              code: "OWNER_HANDOFF_NOT_NEEDED",
            }),
            { status: 409 },
          ),
      ),
    );

    renderOrganizationsPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Send to owner" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Send to owner" }));
    expect(await within(dialog).findByText(/already handed to its owner/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
