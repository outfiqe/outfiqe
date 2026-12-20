import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const useAuthMock = vi.fn();
const isOnTenantHostMock = vi.fn();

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
  useNavigate: () => vi.fn(),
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

describe("admin AccountMenu", () => {
  beforeEach(() => {
    isOnTenantHostMock.mockReturnValue(true);
    useCrmPermissionsMock.mockReturnValue({ organization: undefined });
  });

  it("offers a Outfiqe profile link to a tenant (non-platform) user", () => {
    useAuthMock.mockReturnValue(signedIn(false));

    render(<AccountMenu />);

    expect(screen.getByRole("link", { name: "My Outfiqe profile" })).toHaveAttribute(
      "href",
      `${window.location.origin}/profile`,
    );
  });

  it("hides the Outfiqe profile link from platform staff", () => {
    useAuthMock.mockReturnValue(signedIn(true));

    render(<AccountMenu />);

    expect(screen.queryByRole("link", { name: "My Outfiqe profile" })).not.toBeInTheDocument();
  });

  it("hides the Outfiqe profile link when the CRM is not on a tenant host", () => {
    isOnTenantHostMock.mockReturnValue(false);
    useAuthMock.mockReturnValue(signedIn(false));

    render(<AccountMenu />);

    expect(screen.queryByRole("link", { name: "My Outfiqe profile" })).not.toBeInTheDocument();
  });

  it("links a brand workspace member to the brand's public page on the main site", () => {
    useAuthMock.mockReturnValue(signedIn(false));
    useCrmPermissionsMock.mockReturnValue({ organization: { linkedBrandId: "brand-7" } });

    render(<AccountMenu />);

    expect(screen.getByRole("link", { name: "View brand page" })).toHaveAttribute(
      "href",
      `${window.location.origin}/brand/brand-7`,
    );
  });

  it("offers no brand page link when the organization is not a brand workspace", () => {
    useAuthMock.mockReturnValue(signedIn(false));
    useCrmPermissionsMock.mockReturnValue({ organization: { linkedBrandId: null } });

    render(<AccountMenu />);

    expect(screen.queryByRole("link", { name: "View brand page" })).not.toBeInTheDocument();
  });
});
