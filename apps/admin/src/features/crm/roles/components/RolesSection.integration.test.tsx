import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mswServer } from "@test/integration/msw/server";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { RolesSection } from "./RolesSection";

const API_BASE = "http://localhost:3000/api";

const PERMISSIONS = [
  { key: "tickets:read", label: "View tickets", group: "Support" },
  { key: "tickets:write", label: "Edit tickets", group: "Support" },
  { key: "reports:read", label: "View reports", group: "Activities, tasks & reports" },
  { key: "platform:access", label: "Access platform", group: "Platform" },
];

const ROLES = [
  {
    id: "role-admin",
    name: "Admin",
    isBuiltIn: true,
    permissionKeys: ["tickets:read", "tickets:write", "reports:read"],
  },
  { id: "role-support", name: "Support agent", isBuiltIn: false, permissionKeys: ["tickets:read"] },
];

const mockLists = () => {
  mswServer.use(
    http.get(`${API_BASE}/crm/roles`, () => HttpResponse.json({ success: true, data: ROLES })),
    http.get(`${API_BASE}/crm/permissions`, () =>
      HttpResponse.json({ success: true, data: PERMISSIONS }),
    ),
  );
};

const wrapper = ({ children }: { children: ReactNode }) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
};

const renderRolesSection = (
  overrides: {
    viewerIsSuperAdmin?: boolean;
    viewerPermissionKeys?: string[];
    isBrandWorkspace?: boolean;
  } = {},
) =>
  render(
    <RolesSection
      organizationName="Meridian"
      viewerIsSuperAdmin={overrides.viewerIsSuperAdmin ?? false}
      viewerPermissionKeys={overrides.viewerPermissionKeys ?? []}
      isBrandWorkspace={overrides.isBrandWorkspace}
    />,
    { wrapper },
  );

describe("RolesSection", () => {
  it("lists roles and only offers edit/delete on custom roles to a manager", async () => {
    mockLists();
    renderRolesSection({ viewerPermissionKeys: ["roles:read", "roles:manage"] });

    expect(await screen.findByText("Support agent")).toBeInTheDocument();
    expect(screen.getByText("Built-in")).toBeInTheDocument();

    const adminRow = screen.getByText("Admin").closest("div.rounded-xl") as HTMLElement;
    expect(within(adminRow).queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();

    const supportRow = screen.getByText("Support agent").closest("div.rounded-xl") as HTMLElement;
    expect(within(supportRow).getByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(within(supportRow).getByRole("button", { name: "Delete" })).toBeInTheDocument();
  });

  it("hides every mutating control from a viewer without roles:manage", async () => {
    mockLists();
    renderRolesSection({ viewerPermissionKeys: ["roles:read"] });

    await screen.findByText("Support agent");
    expect(screen.queryByRole("button", { name: "New role" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
  });

  it("omits the withheld platform permission from the matrix and sends the picked subset", async () => {
    mockLists();
    let createdBody: unknown;
    mswServer.use(
      http.post(`${API_BASE}/crm/roles`, async ({ request }) => {
        createdBody = await request.json();
        return HttpResponse.json(
          {
            success: true,
            data: {
              id: "role-new",
              name: "Analyst",
              isBuiltIn: false,
              permissionKeys: ["reports:read"],
            },
          },
          { status: 201 },
        );
      }),
    );

    renderRolesSection({ viewerPermissionKeys: ["roles:read", "roles:manage", "reports:read"] });
    const user = userEvent.setup({ delay: null });

    await user.click(await screen.findByRole("button", { name: "New role" }));
    const dialog = screen.getByRole("dialog");

    expect(within(dialog).queryByText("Access platform")).not.toBeInTheDocument();

    await user.type(within(dialog).getByLabelText("Role name"), "Analyst");
    await user.click(within(dialog).getByRole("checkbox", { name: "View reports" }));
    await user.click(within(dialog).getByRole("button", { name: "Create role" }));

    await waitFor(() =>
      expect(createdBody).toEqual({ name: "Analyst", permissionKeys: ["reports:read"] }),
    );
  });

  it("pre-fills the modal when editing and patches the changed permission set", async () => {
    mockLists();
    let patchedBody: unknown;
    mswServer.use(
      http.patch(`${API_BASE}/crm/roles/role-support`, async ({ request }) => {
        patchedBody = await request.json();
        return HttpResponse.json({
          success: true,
          data: {
            id: "role-support",
            name: "Support agent",
            isBuiltIn: false,
            permissionKeys: ["tickets:read", "tickets:write"],
          },
        });
      }),
    );

    renderRolesSection({ viewerPermissionKeys: ["roles:read", "roles:manage", "tickets:write"] });
    const user = userEvent.setup({ delay: null });

    const supportRow = (await screen.findByText("Support agent")).closest(
      "div.rounded-xl",
    ) as HTMLElement;
    await user.click(within(supportRow).getByRole("button", { name: "Edit" }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByLabelText("Role name")).toHaveValue("Support agent");
    expect(within(dialog).getByRole("checkbox", { name: "View tickets" })).toBeChecked();

    await user.click(within(dialog).getByRole("checkbox", { name: "Edit tickets" }));
    await user.click(within(dialog).getByRole("button", { name: "Save role" }));

    await waitFor(() =>
      expect(patchedBody).toEqual({
        name: "Support agent",
        permissionKeys: ["tickets:read", "tickets:write"],
      }),
    );
  });

  it("disables a permission the viewer doesn't hold themselves and keeps it out of the submitted set", async () => {
    mockLists();
    let patchedBody: unknown;
    mswServer.use(
      http.patch(`${API_BASE}/crm/roles/role-support`, async ({ request }) => {
        patchedBody = await request.json();
        return HttpResponse.json({
          success: true,
          data: {
            id: "role-support",
            name: "Support agent",
            isBuiltIn: false,
            permissionKeys: ["tickets:read"],
          },
        });
      }),
    );

    renderRolesSection({ viewerPermissionKeys: ["roles:read", "roles:manage"] });
    const user = userEvent.setup({ delay: null });

    const supportRow = (await screen.findByText("Support agent")).closest(
      "div.rounded-xl",
    ) as HTMLElement;
    await user.click(within(supportRow).getByRole("button", { name: "Edit" }));

    const dialog = screen.getByRole("dialog");
    const ungrantedCheckbox = within(dialog).getByRole("checkbox", { name: "Edit tickets" });
    expect(ungrantedCheckbox).toBeDisabled();

    await user.click(ungrantedCheckbox);
    expect(ungrantedCheckbox).not.toBeChecked();

    await user.click(within(dialog).getByRole("button", { name: "Save role" }));

    await waitFor(() =>
      expect(patchedBody).toEqual({ name: "Support agent", permissionKeys: ["tickets:read"] }),
    );
  });

  it("surfaces the API message when a role can't be deleted because it's in use", async () => {
    mockLists();
    mswServer.use(
      http.delete(
        `${API_BASE}/crm/roles/role-support`,
        () =>
          new HttpResponse(
            JSON.stringify({
              success: false,
              message: "Reassign every member on this role before deleting it.",
              code: "ROLE_IN_USE",
            }),
            { status: 409 },
          ),
      ),
    );

    renderRolesSection({ viewerPermissionKeys: ["roles:read", "roles:manage"] });
    const user = userEvent.setup({ delay: null });

    const supportRow = (await screen.findByText("Support agent")).closest(
      "div.rounded-xl",
    ) as HTMLElement;
    await user.click(within(supportRow).getByRole("button", { name: "Delete" }));

    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Delete role" }));

    expect(
      await within(dialog).findByText("Reassign every member on this role before deleting it."),
    ).toBeInTheDocument();
  });

  it("renames the organization for a viewer with org:update", async () => {
    mockLists();
    let renameBody: unknown;
    mswServer.use(
      http.patch(`${API_BASE}/crm/organization`, async ({ request }) => {
        renameBody = await request.json();
        return HttpResponse.json({ success: true, data: null });
      }),
    );

    renderRolesSection({ viewerPermissionKeys: ["roles:read", "org:update"] });
    const user = userEvent.setup({ delay: null });

    const nameField = await screen.findByLabelText("Organization name");
    await user.clear(nameField);
    await user.type(nameField, "Meridian Apparel");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(renameBody).toEqual({ name: "Meridian Apparel" }));
  });

  it("shows inline messages, not a browser popup, when a role is submitted empty", async () => {
    mockLists();
    const createRequested = vi.fn();
    mswServer.use(
      http.post(`${API_BASE}/crm/roles`, () => {
        createRequested();
        return HttpResponse.json({ success: true, data: {} }, { status: 201 });
      }),
    );

    renderRolesSection({ viewerPermissionKeys: ["roles:read", "roles:manage", "reports:read"] });
    const user = userEvent.setup({ delay: null });

    await user.click(await screen.findByRole("button", { name: "New role" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Create role" }));

    expect(await within(dialog).findByText("Enter a name for the role.")).toBeInTheDocument();
    expect(
      within(dialog).getByText("Choose at least one permission for this role."),
    ).toBeInTheDocument();
    expect(createRequested).not.toHaveBeenCalled();
  });

  it("asks for a permission when only a name was entered", async () => {
    mockLists();
    const createRequested = vi.fn();
    mswServer.use(
      http.post(`${API_BASE}/crm/roles`, () => {
        createRequested();
        return HttpResponse.json({ success: true, data: {} }, { status: 201 });
      }),
    );

    renderRolesSection({ viewerPermissionKeys: ["roles:read", "roles:manage", "reports:read"] });
    const user = userEvent.setup({ delay: null });

    await user.click(await screen.findByRole("button", { name: "New role" }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("Role name"), "Analyst");
    await user.click(within(dialog).getByRole("button", { name: "Create role" }));

    expect(
      await within(dialog).findByText("Choose at least one permission for this role."),
    ).toBeInTheDocument();
    expect(createRequested).not.toHaveBeenCalled();
  });
});

describe("RolesSection in a brand workspace", () => {
  const BRAND_PERMISSIONS = [
    { key: "orders:view", label: "View orders", group: "Brand workspace" },
    { key: "orders:handle", label: "Handle orders", group: "Brand workspace" },
    { key: "stock:manage", label: "Adjust stock", group: "Brand workspace" },
    { key: "deals:read", label: "View opportunities", group: "Sales" },
    { key: "deals:write", label: "Edit opportunities", group: "Sales" },
    { key: "tickets:read", label: "View tickets", group: "Support" },
    { key: "roles:manage", label: "Create and edit roles", group: "Roles & members" },
  ];
  const BRAND_ROLES = [
    {
      id: "role-viewer",
      name: "Viewer",
      isBuiltIn: true,
      permissionKeys: ["org:read", "orders:view"],
    },
    {
      id: "role-packer",
      name: "Packer",
      isBuiltIn: false,
      permissionKeys: ["org:read", "orders:view", "members:read", "tickets:read"],
    },
  ];

  const mockBrandLists = () =>
    mswServer.use(
      http.get(`${API_BASE}/crm/roles`, () =>
        HttpResponse.json({ success: true, data: BRAND_ROLES }),
      ),
      http.get(`${API_BASE}/crm/permissions`, () =>
        HttpResponse.json({ success: true, data: BRAND_PERMISSIONS }),
      ),
    );

  it("summarises each role by the areas it covers and lists what no role can grant", async () => {
    mockBrandLists();
    renderRolesSection({ isBrandWorkspace: true, viewerIsSuperAdmin: true });

    expect(await screen.findByText("Packer")).toBeInTheDocument();
    expect(screen.getByText("Orders")).toBeInTheDocument();
    expect(screen.getByText("Orders, Support tickets")).toBeInTheDocument();
    expect(screen.getByText("Only the brand owner can do these")).toBeInTheDocument();
    expect(screen.getByText("Bank details")).toBeInTheDocument();
    expect(screen.getByText("Transferring ownership")).toBeInTheDocument();
  });

  it("shows built-in roles without edit or delete controls", async () => {
    mockBrandLists();
    renderRolesSection({ isBrandWorkspace: true, viewerIsSuperAdmin: true });

    const viewerRow = (await screen.findByText("Viewer")).closest("div.rounded-xl");
    if (!(viewerRow instanceof HTMLElement)) throw new Error("Viewer row not found");
    expect(within(viewerRow).getByText("Built-in")).toBeInTheDocument();
    expect(within(viewerRow).queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });

  it("builds a role from the form's areas, keeping workspace access", async () => {
    mockBrandLists();
    let createdBody: unknown;
    mswServer.use(
      http.post(`${API_BASE}/crm/roles`, async ({ request }) => {
        createdBody = await request.json();
        return HttpResponse.json(
          {
            success: true,
            data: { id: "role-new", name: "Stocker", isBuiltIn: false, permissionKeys: [] },
          },
          { status: 201 },
        );
      }),
    );
    renderRolesSection({ isBrandWorkspace: true, viewerIsSuperAdmin: true });
    const user = userEvent.setup({ delay: null });

    await user.click(await screen.findByRole("button", { name: "New role" }));
    const dialog = screen.getByRole("dialog");

    expect(
      within(dialog).getByText("Adjust how many of each item you have in stock."),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("heading", { name: "Brand" })).toBeInTheDocument();
    expect(within(dialog).getByRole("heading", { name: "CRM" })).toBeInTheDocument();
    expect(within(dialog).getByText(/need the CRM add-on/)).toBeInTheDocument();
    expect(within(dialog).queryByText("Create and edit roles")).not.toBeInTheDocument();
    expect(within(dialog).getByText("Only the brand owner can do these")).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText("Role name"), "Stocker");
    await user.click(within(dialog).getByRole("checkbox", { name: "Adjust stock" }));
    await user.click(within(dialog).getByRole("button", { name: "Create role" }));

    await waitFor(() =>
      expect(createdBody).toEqual({
        name: "Stocker",
        permissionKeys: ["org:read", "stock:manage"],
      }),
    );
  });

  it("keeps the permissions outside the form that a role already holds", async () => {
    mockBrandLists();
    let patchedBody: unknown;
    mswServer.use(
      http.patch(`${API_BASE}/crm/roles/role-packer`, async ({ request }) => {
        patchedBody = await request.json();
        return HttpResponse.json({ success: true, data: BRAND_ROLES[1] });
      }),
    );
    renderRolesSection({ isBrandWorkspace: true, viewerIsSuperAdmin: true });
    const user = userEvent.setup({ delay: null });

    const packerRow = (await screen.findByText("Packer")).closest("div.rounded-xl");
    if (!(packerRow instanceof HTMLElement)) throw new Error("Packer row not found");
    await user.click(within(packerRow).getByRole("button", { name: "Edit" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("checkbox", { name: "View orders" })).toBeChecked();
    await user.click(within(dialog).getByRole("checkbox", { name: "Handle orders" }));
    await user.click(within(dialog).getByRole("button", { name: "Save role" }));

    await waitFor(() =>
      expect(patchedBody).toEqual({
        name: "Packer",
        permissionKeys: [
          "org:read",
          "members:read",
          "orders:view",
          "tickets:read",
          "orders:handle",
        ],
      }),
    );
  });

  it("removes an unticked CRM permission and ticks the view key an edit key needs", async () => {
    mockBrandLists();
    let patchedBody: unknown;
    mswServer.use(
      http.patch(`${API_BASE}/crm/roles/role-packer`, async ({ request }) => {
        patchedBody = await request.json();
        return HttpResponse.json({ success: true, data: BRAND_ROLES[1] });
      }),
    );
    renderRolesSection({ isBrandWorkspace: true, viewerIsSuperAdmin: true });
    const user = userEvent.setup({ delay: null });

    const packerRow = (await screen.findByText("Packer")).closest("div.rounded-xl");
    if (!(packerRow instanceof HTMLElement)) throw new Error("Packer row not found");
    await user.click(within(packerRow).getByRole("button", { name: "Edit" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("checkbox", { name: "View tickets" }));
    await user.click(within(dialog).getByRole("checkbox", { name: "Edit opportunities" }));
    expect(within(dialog).getByRole("checkbox", { name: "View opportunities" })).toBeChecked();
    await user.click(within(dialog).getByRole("button", { name: "Save role" }));

    await waitFor(() =>
      expect(patchedBody).toEqual({
        name: "Packer",
        permissionKeys: ["org:read", "members:read", "orders:view", "deals:read", "deals:write"],
      }),
    );
  });

  it("is read-only for a member who isn't the owner even if their role manages roles", async () => {
    mockBrandLists();
    renderRolesSection({
      isBrandWorkspace: true,
      viewerPermissionKeys: ["roles:read", "roles:manage"],
    });

    await screen.findByText("Packer");
    expect(screen.queryByRole("button", { name: "New role" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });

  it("leaves a non-brand workspace without the owner-only note", async () => {
    mockLists();
    renderRolesSection({ viewerPermissionKeys: ["roles:read"] });

    await screen.findByText("Support agent");
    expect(screen.getByText("1 permission")).toBeInTheDocument();
    expect(screen.queryByText("Only the brand owner can do these")).not.toBeInTheDocument();
  });
});
