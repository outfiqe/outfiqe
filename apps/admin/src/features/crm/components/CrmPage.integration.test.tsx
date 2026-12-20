import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { mswServer } from "@test/integration/msw/server";
import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { CrmPage } from "./CrmPage";

const API_BASE = "http://localhost:3000/api";
const CURRENT_USER_ID = "current-user-id";

vi.mock("@/features/auth/components/AuthContext", () => ({
  useAuth: () => ({
    state: { status: "signed-in", user: { id: CURRENT_USER_ID } },
  }),
}));

vi.mock("@/features/product-tour", async () => ({
  ...(await vi.importActual("@/features/product-tour")),
  CrmDashboardTour: () => <p>Welcome tour</p>,
}));

const wrapper = ({ children }: { children: ReactNode }) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const rootRoute = createRootRoute({ component: () => <>{children}</> });
  const childRoutes = [
    "/crm",
    "/crm/partners",
    "/crm/customers",
    "/crm/pipeline",
    "/crm/tasks",
    "/crm/support",
    "/crm/reports",
    "/crm/roles",
    "/crm/audit",
    "/crm/billing",
  ].map((path) => createRoute({ getParentRoute: () => rootRoute, path }));
  const router = createRouter({
    routeTree: rootRoute.addChildren(childRoutes),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
};

const mockOrganizationEndpoint = (
  overrides: Partial<{
    viewerIsSuperAdmin: boolean;
    viewerPermissionKeys: string[];
    linkedBrandId: string | null;
    advancedFeaturesEnabled: boolean;
    pendingOwnershipTransfer: {
      id: string;
      toMembershipId: string;
      toUserId: string;
      toUserName: string;
      fromUserName: string;
      removeSenderMembershipOnAccept: boolean;
      expiresAt: string;
    } | null;
  }> = {},
) => {
  mswServer.use(
    http.get(`${API_BASE}/crm/organization`, () =>
      HttpResponse.json({
        success: true,
        data: {
          id: "org-1",
          name: "Meridian Apparel Co.",
          subdomain: "meridian",
          plan: "trial",
          trialEndsAt: "2026-09-08T00:00:00.000Z",
          linkedBrandId: "brand-1",
          superAdminMembershipId: "membership-1",
          viewerIsSuperAdmin: false,
          viewerPermissionKeys: [],
          pendingOwnershipTransfer: null,
          advancedFeaturesEnabled: true,
          ...overrides,
        },
      }),
    ),
  );
};

const mockEmptyMemberLists = () =>
  mswServer.use(
    http.get(`${API_BASE}/crm/roles`, () => HttpResponse.json({ success: true, data: [] })),
    http.get(`${API_BASE}/crm/members`, () => HttpResponse.json({ success: true, data: [] })),
    http.get(`${API_BASE}/crm/invites`, () => HttpResponse.json({ success: true, data: [] })),
  );

describe("CrmPage", () => {
  it("renders the organization banner alongside the members and invite sections", async () => {
    mockOrganizationEndpoint({ viewerIsSuperAdmin: true, linkedBrandId: null });
    mockEmptyMemberLists();

    render(<CrmPage />, { wrapper });

    expect(await screen.findByText(/Meridian Apparel Co\. · trial/)).toBeInTheDocument();
    expect(screen.getByText("Members")).toBeInTheDocument();
    expect(screen.getByText("Invite a staff member")).toBeInTheDocument();
  });

  it("points a brand workspace owner to Brand, Staff instead of managing staff here", async () => {
    mockOrganizationEndpoint({ viewerIsSuperAdmin: true });
    mockEmptyMemberLists();

    render(<CrmPage />, { wrapper });

    expect(await screen.findByRole("link", { name: "Brand → Staff" })).toBeInTheDocument();
    expect(screen.queryByText("Staff")).not.toBeInTheDocument();
    expect(screen.queryByText("Invite staff")).not.toBeInTheDocument();
    expect(screen.queryByText("Members")).not.toBeInTheDocument();
  });

  it("shows brand staff a clear note instead of staff management or the empty-role text", async () => {
    mockOrganizationEndpoint({ viewerPermissionKeys: ["members:read", "members:invite"] });
    mockEmptyMemberLists();

    render(<CrmPage />, { wrapper });

    expect(
      await screen.findByText(/Your work in this workspace lives under Brand/),
    ).toBeInTheDocument();
    expect(screen.queryByText("Invite staff")).not.toBeInTheDocument();
    expect(screen.queryByText("There's nothing here for your role yet.")).not.toBeInTheDocument();
  });

  it("still offers the invite form to a non-brand role that holds the invite permission", async () => {
    mockOrganizationEndpoint({
      linkedBrandId: null,
      viewerPermissionKeys: ["members:read", "members:invite"],
    });
    mockEmptyMemberLists();

    render(<CrmPage />, { wrapper });

    expect(await screen.findByText("Invite a staff member")).toBeInTheDocument();
  });

  it("tells the viewer to use their invite link when they have no access to this organization", async () => {
    mswServer.use(
      http.get(
        `${API_BASE}/crm/organization`,
        () =>
          new HttpResponse(
            JSON.stringify({
              success: false,
              message: "You do not have permission to do this.",
              code: "FORBIDDEN",
            }),
            { status: 403 },
          ),
      ),
    );

    render(<CrmPage />, { wrapper });

    expect(await screen.findByText(/open the link from your invite email/)).toBeInTheDocument();
  });

  it("hides members and invite sections for a role without those permissions", async () => {
    mockOrganizationEndpoint({
      linkedBrandId: null,
      viewerPermissionKeys: ["org:read", "deals:read"],
    });

    render(<CrmPage />, { wrapper });

    expect(await screen.findByText(/Meridian Apparel Co\. · trial/)).toBeInTheDocument();
    expect(screen.getByText("There's nothing here for your role yet.")).toBeInTheDocument();
    expect(screen.queryByText("Members")).not.toBeInTheDocument();
    expect(screen.queryByText("Invite a staff member")).not.toBeInTheDocument();
  });

  it("shows the SUPERADMIN a cancel option for a transfer they started", async () => {
    mockOrganizationEndpoint({
      viewerIsSuperAdmin: true,
      pendingOwnershipTransfer: {
        id: "transfer-1",
        toMembershipId: "membership-2",
        toUserId: "some-other-user-id",
        toUserName: "Sunita Adhikari",
        fromUserName: "Bipin Karki",
        removeSenderMembershipOnAccept: false,
        expiresAt: "2026-09-08T00:00:00.000Z",
      },
    });
    mswServer.use(
      http.get(`${API_BASE}/crm/roles`, () => HttpResponse.json({ success: true, data: [] })),
      http.get(`${API_BASE}/crm/members`, () => HttpResponse.json({ success: true, data: [] })),
      http.get(`${API_BASE}/crm/invites`, () => HttpResponse.json({ success: true, data: [] })),
    );

    render(<CrmPage />, { wrapper });

    expect(await screen.findByText("Sunita Adhikari")).toBeInTheDocument();
    expect(screen.getByText(/is pending their acceptance/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
  });

  it("shows the recipient accept/decline actions for a transfer addressed to them", async () => {
    mockOrganizationEndpoint({
      pendingOwnershipTransfer: {
        id: "transfer-1",
        toMembershipId: "membership-2",
        toUserId: CURRENT_USER_ID,
        toUserName: "Current User",
        fromUserName: "Bipin Karki",
        removeSenderMembershipOnAccept: false,
        expiresAt: "2026-09-08T00:00:00.000Z",
      },
    });

    render(<CrmPage />, { wrapper });

    expect(
      await screen.findByText(/You've been asked to become the owner of Meridian Apparel Co\./),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Accept" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Decline" })).toBeInTheDocument();
  });

  it("tells a new brand's owner Outfiqe set this up, and holds the tour until they answer", async () => {
    mockOrganizationEndpoint({
      pendingOwnershipTransfer: {
        id: "transfer-1",
        toMembershipId: "membership-2",
        toUserId: CURRENT_USER_ID,
        toUserName: "Current User",
        fromUserName: "Bipin Karki",
        removeSenderMembershipOnAccept: true,
        expiresAt: "2026-09-08T00:00:00.000Z",
      },
    });

    render(<CrmPage />, { wrapper });

    expect(
      await screen.findByText(
        "Outfiqe has set up this CRM for Meridian Apparel Co.. Accept to become its owner.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Welcome tour")).not.toBeInTheDocument();
  });

  it("shows the tour once there's no ownership question waiting", async () => {
    mockOrganizationEndpoint();

    render(<CrmPage />, { wrapper });

    expect(await screen.findByText("Welcome tour")).toBeInTheDocument();
  });

  it("shows a bystander neither the cancel nor the accept/decline actions", async () => {
    mockOrganizationEndpoint({
      pendingOwnershipTransfer: {
        id: "transfer-1",
        toMembershipId: "membership-2",
        toUserId: "some-other-user-id",
        toUserName: "Sunita Adhikari",
        fromUserName: "Bipin Karki",
        removeSenderMembershipOnAccept: false,
        expiresAt: "2026-09-08T00:00:00.000Z",
      },
    });

    render(<CrmPage />, { wrapper });

    expect(await screen.findByText(/Meridian Apparel Co\. · trial/)).toBeInTheDocument();
    expect(screen.queryByText(/pending their acceptance/)).not.toBeInTheDocument();
    expect(screen.queryByText(/You've been asked to become the owner/)).not.toBeInTheDocument();
  });
});
