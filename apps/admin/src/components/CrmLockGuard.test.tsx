import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Organization } from "@/features/crm/api/crmSchemas";

const useAuthMock = vi.fn();
const useCrmOrganizationQueryMock = vi.fn();
const pathnameMock = vi.fn();
const navigateMock = vi.fn();

vi.mock("@/features/auth/components/AuthContext", () => ({
  useAuth: () => useAuthMock(),
}));

vi.mock("@/features/crm/hooks/useCrmOrganizationQuery", () => ({
  useCrmOrganizationQuery: (options: unknown) => useCrmOrganizationQueryMock(options),
}));

vi.mock("@tanstack/react-router", () => ({
  useRouterState: ({ select }: { select: (routerState: unknown) => unknown }) =>
    select({ location: { pathname: pathnameMock() }, matches: [] }),
  useNavigate: () => navigateMock,
}));

import { CrmLockGuard } from "./CrmLockGuard";

const brandOwner = {
  state: {
    status: "signed-in" as const,
    user: { id: "user-1", hasPlatformAccess: false },
  },
};

const lapsedOrganization: Organization = {
  id: "org-1",
  name: "Meridian",
  plan: "trial",
  trialEndsAt: null,
  linkedBrandId: "brand-1",
  superAdminMembershipId: "membership-1",
  viewerIsSuperAdmin: true,
  viewerPermissionKeys: [],
  pendingOwnershipTransfer: null,
  advancedFeaturesEnabled: false,
};

const renderGuard = () =>
  render(
    <CrmLockGuard>
      <p>Page content</p>
    </CrmLockGuard>,
  );

describe("CrmLockGuard", () => {
  beforeEach(() => {
    navigateMock.mockReset();
    useAuthMock.mockReturnValue(brandOwner);
    useCrmOrganizationQueryMock.mockReturnValue({
      data: lapsedOrganization,
      isPending: false,
    });
    pathnameMock.mockReturnValue("/crm/customers");
  });

  it("sends the owner of a lapsed brand workspace from a CRM page to the upgrade page", () => {
    renderGuard();

    expect(navigateMock).toHaveBeenCalledWith({
      href: "/crm/upgrade?feature=customers",
      replace: true,
    });
    expect(screen.queryByText("Page content")).not.toBeInTheDocument();
  });

  it("shows the page when the CRM add-on is active", () => {
    useCrmOrganizationQueryMock.mockReturnValue({
      data: { ...lapsedOrganization, advancedFeaturesEnabled: true },
      isPending: false,
    });
    renderGuard();

    expect(screen.getByText("Page content")).toBeInTheDocument();
  });

  it("shows a loading placeholder while the organization is loading on a CRM page", () => {
    useCrmOrganizationQueryMock.mockReturnValue({ data: undefined, isPending: true });
    renderGuard();

    expect(screen.getByText("Loading page")).toBeInTheDocument();
    expect(screen.queryByText("Page content")).not.toBeInTheDocument();
  });

  it("does not look up the organization or redirect outside the CRM", () => {
    pathnameMock.mockReturnValue("/brand/products");
    renderGuard();

    expect(screen.getByText("Page content")).toBeInTheDocument();
    expect(useCrmOrganizationQueryMock).toHaveBeenCalledWith({ enabled: false });
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it("shows the page when nobody is signed in", () => {
    useAuthMock.mockReturnValue({ state: { status: "signed-out" } });
    renderGuard();

    expect(screen.getByText("Page content")).toBeInTheDocument();
  });
});
