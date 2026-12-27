import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AdminUser } from "@/features/auth/api/authSchemas";
import type { Organization } from "@/features/crm/api/crmSchemas";
import { renderWithRouter } from "@/testing/renderWithRouter";

const useAuthMock = vi.fn();
const useCrmOrganizationQueryMock = vi.fn();

vi.mock("@/features/auth/components/AuthContext", () => ({
  useAuth: () => useAuthMock(),
}));
vi.mock("@/features/crm/hooks/useCrmOrganizationQuery", () => ({
  useCrmOrganizationQuery: () => useCrmOrganizationQueryMock(),
}));
vi.mock("@/features/crm/components/CrmSearchBox", () => ({
  CrmSearchBox: () => <p>CRM search box</p>,
}));
vi.mock("@/features/crm/components/ImpersonationActivityBanner", () => ({
  ImpersonationActivityBanner: () => null,
}));
vi.mock("@/features/notifications", () => ({ AdminNotificationBell: () => null }));
vi.mock("@/features/workspace-switcher/components/WorkspaceSwitcher", () => ({
  WorkspaceSwitcher: () => null,
}));
vi.mock("./AccountMenu", () => ({ AccountMenu: () => null }));

import { AppShell } from "./AppShell";

const brandUser: AdminUser = {
  id: "user-1",
  name: "Asha Rai",
  email: "asha@meridian.test",
  avatarUrl: null,
  role: "ADMIN",
  hasPlatformAccess: false,
  isCoFounder: false,
  hiddenPlatformNavKeys: [],
  platformPermissionKeys: [],
  crmHomeSubdomain: null,
};

const organization = (overrides: Partial<Organization> = {}): Organization => ({
  id: "org-1",
  name: "Meridian",
  plan: "trial",
  trialEndsAt: null,
  linkedBrandId: "brand-1",
  superAdminMembershipId: null,
  viewerIsSuperAdmin: true,
  viewerPermissionKeys: [],
  pendingOwnershipTransfer: null,
  advancedFeaturesEnabled: false,
  ...overrides,
});

const signInAs = (user: AdminUser, crmOrganization: Organization | undefined) => {
  useAuthMock.mockReturnValue({ state: { status: "signed-in", user }, logout: vi.fn() });
  useCrmOrganizationQueryMock.mockReturnValue({ data: crmOrganization, isFetched: true });
};

const useViewport = (isBelowDesktop: boolean) =>
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: isBelowDesktop && query === "(max-width: 1023.98px)",
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  );

const renderShell = (path = "/", initialEntry = path) =>
  renderWithRouter(<AppShell>Page body</AppShell>, { path, initialEntry });

const openMenu = async () => {
  const user = userEvent.setup();
  const menuButton = await screen.findByRole("button", { name: "Open menu" });
  await user.click(menuButton);
  return { user, menuButton, menu: await screen.findByRole("dialog") };
};

describe("AppShell navigation", () => {
  beforeEach(() => {
    useViewport(true);
    signInAs(brandUser, organization());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the sidebar and no menu button on desktop", async () => {
    useViewport(false);

    renderShell();

    expect(await screen.findByRole("navigation", { name: "Admin" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open menu" })).not.toBeInTheDocument();
  });

  it("hides the navigation behind a collapsed menu button below desktop", async () => {
    renderShell();

    const menuButton = await screen.findByRole("button", { name: "Open menu" });

    expect(menuButton).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("navigation", { name: "Admin" })).not.toBeInTheDocument();
  });

  it("gives a brand owner their pages, account, search and locked CRM groups", async () => {
    renderShell();

    const { menu, menuButton } = await openMenu();

    expect(menuButton).toHaveAttribute("aria-expanded", "true");
    expect(screen.getAllByRole("navigation", { name: "Admin" })).toHaveLength(1);
    expect(within(menu).getByText("Asha Rai")).toBeInTheDocument();
    expect(within(menu).getByText("Owner")).toBeInTheDocument();
    expect(
      within(menu).getByRole("combobox", { name: "Search admin modules" }),
    ).toBeInTheDocument();
    expect(within(menu).getByRole("link", { name: /^Team/ })).toBeInTheDocument();
    expect(within(menu).getByRole("link", { name: /Customers.*Pro.*locked/ })).toHaveAttribute(
      "href",
      "/crm/customers",
    );
    expect(
      within(menu).queryByRole("button", { name: "Collapse sidebar" }),
    ).not.toBeInTheDocument();
  });

  it("gives a staff member only the pages their role allows", async () => {
    signInAs(
      brandUser,
      organization({
        viewerIsSuperAdmin: false,
        viewerRoleName: "Packer",
        viewerPermissionKeys: ["orders:view"],
      }),
    );
    renderShell();

    const { menu } = await openMenu();

    expect(within(menu).getByText("Packer")).toBeInTheDocument();
    expect(within(menu).getByRole("link", { name: "Orders" })).toBeInTheDocument();
    expect(within(menu).queryByRole("link", { name: "Products" })).not.toBeInTheDocument();
    expect(within(menu).queryByRole("link", { name: "Staff" })).not.toBeInTheDocument();
    expect(within(menu).queryByRole("link", { name: /locked/ })).not.toBeInTheDocument();
  });

  it("opens the group of the feature the upgrade page is explaining", async () => {
    useViewport(false);

    renderShell("/crm/upgrade", "/crm/upgrade?feature=contacts");

    const contacts = await screen.findByRole("link", { name: /Contacts.*locked/ });
    expect(contacts).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Collapse Customers" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Expand Sales" })).toBeInTheDocument();
  });

  it("highlights the same feature in the phone menu", async () => {
    renderShell("/crm/upgrade", "/crm/upgrade?feature=partners");

    const { menu } = await openMenu();

    expect(within(menu).getByRole("link", { name: /Partners.*locked/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it.each(["/crm/roles", "/crm/audit"])(
    "leaves the CRM search off %s while the CRM is locked",
    async (path) => {
      useViewport(false);

      renderShell(path);

      expect(await screen.findByText("Page body")).toBeInTheDocument();
      expect(screen.queryByText("CRM search box")).not.toBeInTheDocument();
    },
  );

  it("shows the CRM search on CRM pages once the CRM is active", async () => {
    signInAs(brandUser, organization({ advancedFeaturesEnabled: true }));

    renderShell("/crm/roles");

    expect(await screen.findByText("CRM search box")).toBeInTheDocument();
  });

  it("gives a platform admin the platform section", async () => {
    signInAs({ ...brandUser, hasPlatformAccess: true }, undefined);
    renderShell();

    const { menu } = await openMenu();

    expect(within(menu).getByText("Platform")).toBeInTheDocument();
  });

  it("closes after choosing a page and returns focus to the menu button", async () => {
    const { router } = renderShell();
    const { menu, menuButton } = await openMenu();

    fireEvent.click(within(menu).getByRole("link", { name: "Orders" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(router.state.location.pathname).toBe("/brand/orders");
    expect(menuButton).toHaveAttribute("aria-expanded", "false");
    expect(menuButton).toHaveFocus();
  });

  it("closes when the route changes underneath it and stays closed on the way back", async () => {
    const { router } = renderShell();
    const { menuButton } = await openMenu();

    await act(() => router.navigate({ href: "/brand/returns" }));
    await waitFor(() => expect(menuButton).toHaveAttribute("aria-expanded", "false"));
    await act(() => router.navigate({ href: "/" }));

    expect(menuButton).toHaveAttribute("aria-expanded", "false");
  });

  it("shows placeholders while the navigation is still loading", async () => {
    useCrmOrganizationQueryMock.mockReturnValue({ data: undefined, isFetched: false });
    renderShell();

    const { menu } = await openMenu();

    expect(within(menu).getByRole("navigation", { name: "Admin" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
  });
});
