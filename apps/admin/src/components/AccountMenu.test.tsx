import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const useAuthMock = vi.fn();
const isOnTenantHostMock = vi.fn();
const navigateMock = vi.fn();

vi.mock("@/features/auth/components/AuthContext", () => ({
  useAuth: () => useAuthMock(),
}));

const useCrmPermissionsMock = vi.fn();

vi.mock("@/features/crm/hooks/useCrmPermissions", () => ({
  useCrmPermissions: () => useCrmPermissionsMock(),
}));

vi.mock("@/lib/tenantHost", () => ({
  isOnTenantHost: () => isOnTenantHostMock(),
}));

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigateMock,
}));

import { AccountMenu } from "./AccountMenu";

const signedIn = (hasPlatformAccess: boolean) => ({
  state: {
    status: "signed-in" as const,
    user: {
      id: "user-1",
      name: "Bikash Shrestha",
      avatarUrl: null,
      hasPlatformAccess,
    },
  },
  logout: vi.fn(),
});

const openAccountMenu = async () => {
  render(<AccountMenu />);
  await userEvent.click(screen.getByRole("button", { name: "Your account" }));
};

describe("admin AccountMenu", () => {
  beforeEach(() => {
    isOnTenantHostMock.mockReturnValue(true);
    useCrmPermissionsMock.mockReturnValue({ organization: undefined });
  });

  it("offers a Outfiqe profile link to a tenant (non-platform) user", async () => {
    useAuthMock.mockReturnValue(signedIn(false));

    await openAccountMenu();

    expect(screen.getByRole("link", { name: "My Outfiqe profile" })).toHaveAttribute(
      "href",
      `${window.location.origin}/profile`,
    );
  });

  it("hides the Outfiqe profile link from platform staff", async () => {
    useAuthMock.mockReturnValue(signedIn(true));

    await openAccountMenu();

    expect(screen.queryByRole("link", { name: "My Outfiqe profile" })).not.toBeInTheDocument();
  });

  it("hides the Outfiqe profile link when the CRM is not on a tenant host", async () => {
    isOnTenantHostMock.mockReturnValue(false);
    useAuthMock.mockReturnValue(signedIn(false));

    await openAccountMenu();

    expect(screen.queryByRole("link", { name: "My Outfiqe profile" })).not.toBeInTheDocument();
  });

  it("links a brand workspace member to the brand's public page on the main site", async () => {
    useAuthMock.mockReturnValue(signedIn(false));
    useCrmPermissionsMock.mockReturnValue({ organization: { linkedBrandId: "brand-7" } });

    await openAccountMenu();

    expect(screen.getByRole("link", { name: "View brand page" })).toHaveAttribute(
      "href",
      `${window.location.origin}/brand/brand-7`,
    );
  });

  it("offers no brand page link when the organization is not a brand workspace", async () => {
    useAuthMock.mockReturnValue(signedIn(false));
    useCrmPermissionsMock.mockReturnValue({ organization: { linkedBrandId: null } });

    await openAccountMenu();

    expect(screen.queryByRole("link", { name: "View brand page" })).not.toBeInTheDocument();
  });

  it("stays closed until it is pressed, then signs the member out", async () => {
    const session = signedIn(false);
    useAuthMock.mockReturnValue(session);

    render(<AccountMenu />);
    expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Your account" }));
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));

    expect(session.logout).toHaveBeenCalledOnce();
  });

  it("closes after choosing Edit profile", async () => {
    useAuthMock.mockReturnValue(signedIn(false));

    await openAccountMenu();
    await userEvent.click(screen.getByRole("button", { name: "Edit profile" }));

    expect(navigateMock).toHaveBeenCalledWith({ to: "/profile" });
    expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();
  });
});
