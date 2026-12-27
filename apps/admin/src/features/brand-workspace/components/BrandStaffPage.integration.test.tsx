import { expectBlocked } from "@test/blockedControls";
import {
  API_BASE,
  mockBrandWorkspace,
  respondWithData,
  respondWithError,
} from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { describe, expect, it, vi } from "vitest";

import { BrandStaffPage } from "./BrandStaffPage";

const OWNER_USER_ID = "owner-user";

vi.mock("@/features/auth/components/AuthContext", () => ({
  useAuth: () => ({ state: { status: "signed-in", user: { id: OWNER_USER_ID } } }),
}));

const ROLES = [
  { id: "role-manager", name: "Manager", isBuiltIn: true, permissionKeys: ["orders:view"] },
  { id: "role-viewer", name: "Viewer", isBuiltIn: true, permissionKeys: ["orders:view"] },
];

const MEMBERS = [
  {
    id: "membership-owner",
    userId: OWNER_USER_ID,
    userName: "Asha Owner",
    userEmail: "asha@meridian.test",
    roleId: "role-manager",
    roleName: "Manager",
    status: "ACTIVE",
    isSuperAdmin: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "membership-staff",
    userId: "staff-user",
    userName: "Bina Staff",
    userEmail: "bina@example.test",
    roleId: "role-viewer",
    roleName: "Viewer",
    status: "ACTIVE",
    isSuperAdmin: false,
    createdAt: "2026-02-01T00:00:00.000Z",
  },
];

const mockStaffLists = (seats: unknown = { used: 2, limit: 2 }) =>
  mswServer.use(
    http.get(`${API_BASE}/crm/roles`, () => respondWithData(ROLES)),
    http.get(`${API_BASE}/crm/members`, () => respondWithData(MEMBERS)),
    http.get(`${API_BASE}/crm/invites`, () => respondWithData([])),
    http.get(`${API_BASE}/brands/me/workspace`, () =>
      respondWithData({ id: "org-1", name: "Meridian", subdomain: "meridian", seats }),
    ),
  );

const renderStaffPage = () => renderWithRouter(<BrandStaffPage />, { path: "/brand/staff" });

describe("BrandStaffPage", () => {
  it("shows the owner each staff member with their role and the seats in use", async () => {
    mockBrandWorkspace({ isSuperAdmin: true });
    mockStaffLists({ used: 2, limit: 3 });
    renderStaffPage();

    expect(await screen.findByRole("heading", { name: "Staff", level: 1 })).toBeInTheDocument();
    expect(await screen.findByText("Bina Staff")).toBeInTheDocument();
    expect(screen.getByText("bina@example.test")).toBeInTheDocument();
    expect(screen.getByText("Owner")).toBeInTheDocument();
    expect(await screen.findByText("2 of 3 seats in use")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Roles" })).toBeInTheDocument();
  });

  it("tells the owner to free a seat when every seat is taken", async () => {
    mockBrandWorkspace({ isSuperAdmin: true });
    mockStaffLists({ used: 2, limit: 2 });
    renderStaffPage();

    expect(await screen.findByText("2 of 2 seats in use")).toBeInTheDocument();
    expect(
      screen.getByText(/Remove someone or revoke an invite to free a seat/),
    ).toBeInTheDocument();
  });

  it("says there is no limit when the workspace has unlimited seats", async () => {
    mockBrandWorkspace({ isSuperAdmin: true });
    mockStaffLists({ used: 4, limit: null });
    renderStaffPage();

    expect(await screen.findByText("4 seats in use, no limit")).toBeInTheDocument();
  });

  it("still shows the staff list when the seat count can't be read", async () => {
    mockBrandWorkspace({ isSuperAdmin: true });
    mockStaffLists();
    mswServer.use(
      http.get(`${API_BASE}/brands/me/workspace`, () =>
        respondWithError("BRAND_OWNER_ONLY", "Nope", 403),
      ),
    );
    renderStaffPage();

    expect(await screen.findByText("Bina Staff")).toBeInTheDocument();
    expect(screen.queryByTestId("brand-seat-usage")).not.toBeInTheDocument();
  });

  it("explains that staff need a shopper account on the invite form", async () => {
    mockBrandWorkspace({ isSuperAdmin: true });
    mockStaffLists();
    renderStaffPage();

    expect(await screen.findByRole("heading", { name: "Invite staff" })).toBeInTheDocument();
    expect(
      screen.getByText(/Staff sign in with their personal Outfiqe shopper account/),
    ).toBeInTheDocument();
  });

  it.each([
    [
      "EMAIL_NOT_ELIGIBLE",
      409,
      "That email can't be added as staff. Staff need a regular Outfiqe shopper account, so use their personal email.",
    ],
    [
      "SEAT_LIMIT_REACHED",
      409,
      "Every staff seat is in use. Remove someone or revoke a pending invite to free a seat.",
    ],
    ["BRAND_OWNER_ONLY", 403, "Only the brand owner can manage staff and roles."],
  ])("explains a refused invite (%s) in plain words", async (code, status, sentence) => {
    mockBrandWorkspace({ isSuperAdmin: true });
    mockStaffLists();
    mswServer.use(
      http.post(`${API_BASE}/crm/invites`, () => respondWithError(code, "Server wording", status)),
    );
    renderStaffPage();
    const user = userEvent.setup({ delay: null });

    await user.type(await screen.findByLabelText("Email"), "new@example.test");
    await user.selectOptions(screen.getByLabelText("Role"), "role-viewer");
    await user.click(screen.getByRole("button", { name: "Send invite" }));

    expect(await screen.findByText(sentence)).toBeInTheDocument();
  });

  it("lets the owner change a member's role", async () => {
    mockBrandWorkspace({ isSuperAdmin: true });
    mockStaffLists();
    let patchedBody: unknown;
    mswServer.use(
      http.patch(`${API_BASE}/crm/members/membership-staff`, async ({ request }) => {
        patchedBody = await request.json();
        return respondWithData(null);
      }),
    );
    renderStaffPage();
    const user = userEvent.setup({ delay: null });

    const staffRow = (await screen.findByText("Bina Staff")).closest("div.rounded-xl");
    if (!(staffRow instanceof HTMLElement)) throw new Error("Staff row not found");
    await user.selectOptions(within(staffRow).getByRole("combobox"), "role-manager");
    await user.click(await screen.findByRole("button", { name: "Change role" }));

    await waitFor(() => expect(patchedBody).toEqual({ roleId: "role-manager" }));
  });

  it("lets the owner deactivate a member", async () => {
    mockBrandWorkspace({ isSuperAdmin: true });
    mockStaffLists();
    let patchedBody: unknown;
    mswServer.use(
      http.patch(`${API_BASE}/crm/members/membership-staff`, async ({ request }) => {
        patchedBody = await request.json();
        return respondWithData(null);
      }),
    );
    renderStaffPage();
    const user = userEvent.setup({ delay: null });

    const staffRow = (await screen.findByText("Bina Staff")).closest("div.rounded-xl");
    if (!(staffRow instanceof HTMLElement)) throw new Error("Staff row not found");
    await user.click(within(staffRow).getByRole("button", { name: "Deactivate" }));

    await waitFor(() => expect(patchedBody).toEqual({ status: "DEACTIVATED" }));
  });

  it("gives a member who may read staff a read-only list", async () => {
    mockBrandWorkspace({ permissionKeys: ["members:read"] });
    mockStaffLists();
    renderStaffPage();

    expect(await screen.findByText("Bina Staff")).toBeInTheDocument();
    expect(
      screen.getByText("Only the brand owner can invite staff or change who has access."),
    ).toBeInTheDocument();
    screen.getAllByRole("combobox").forEach((roleSelect) => expect(roleSelect).toBeDisabled());
    expectBlocked("Deactivate");
    expect(screen.queryByRole("heading", { name: "Invite staff" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("brand-seat-usage")).not.toBeInTheDocument();
  });

  it("keeps out a member whose role can't read staff", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view"] });
    renderStaffPage();

    expect(
      await screen.findByRole("heading", { name: "You don't have access to this page" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Bina Staff")).not.toBeInTheDocument();
  });

  it("is not available outside a brand workspace", async () => {
    mockBrandWorkspace({ isSuperAdmin: true, linkedBrandId: null });
    renderStaffPage();

    expect(
      await screen.findByText("This page is only available inside a brand's workspace."),
    ).toBeInTheDocument();
  });
});
