import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth, useLogout } from "@/features/auth";
import { AuthStatus, CreatorStatus, UserRole, type UserSession } from "@/features/auth/types";
import { useTenantHost } from "@/shared/hooks/useTenantHost";

import { DashboardSidebar } from "./DashboardSidebar";

vi.mock("@/features/auth", () => ({
  useAuth: vi.fn(),
  useLogout: vi.fn(),
}));

vi.mock("@/shared/hooks/useTenantHost", () => ({
  useTenantHost: vi.fn(),
}));

vi.mock("@/shared/hooks/useFeatureFlag", () => ({
  useFeatureFlag: () => false,
}));

vi.mock("@/features/creator-dashboard/earnings/hooks/useCommissionEligibility", () => ({
  useCommissionEligibility: () => ({ canEarn: false }),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/profile",
  useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock("next/link", () => ({
  __esModule: true,
  default: ({
    href,
    children,
    onNavigate: _onNavigate,
    prefetch: _prefetch,
    ...rest
  }: {
    href: string | { pathname: string };
    children: ReactNode;
    onNavigate?: () => void;
    prefetch?: boolean;
  }) => (
    <a href={typeof href === "string" ? href : href.pathname} {...rest}>
      {children}
    </a>
  ),
  useLinkStatus: () => ({ pending: false }),
}));

const buildUser = (overrides: Partial<UserSession> = {}): UserSession => ({
  id: "user-1",
  name: "Bikash Shrestha",
  email: "bikash@outfiqe.test",
  avatarUrl: null,
  role: UserRole.BRAND_OWNER,
  isCreator: false,
  creatorStatus: CreatorStatus.NONE,
  ...overrides,
});

const mockAuth = (overrides: Partial<ReturnType<typeof useAuth>>) => {
  vi.mocked(useAuth).mockReturnValue({
    state: { status: AuthStatus.AUTHENTICATED, user: buildUser(), accessToken: "token" },
    isAuthenticated: true,
    isAuthResolved: true,
    isBrandOwner: true,
    isStaff: false,
    isCreator: false,
    isShopper: false,
    isRider: false,
    isWorkAccount: false,
    hasCrmAccess: false,
    dispatch: vi.fn(),
    logout: vi.fn(),
    updateUser: vi.fn(),
    ...overrides,
  } as ReturnType<typeof useAuth>);
};

beforeAll(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    }),
  );
});

const buildIdleLogoutMutation = (): ReturnType<typeof useLogout> => ({
  context: undefined,
  data: undefined,
  error: null,
  failureCount: 0,
  failureReason: null,
  isPaused: false,
  status: "idle",
  variables: undefined,
  submittedAt: 0,
  isError: false,
  isIdle: true,
  isPending: false,
  isSuccess: false,
  mutate: vi.fn(),
  mutateAsync: vi.fn(),
  reset: vi.fn(),
});

describe("DashboardSidebar", () => {
  beforeEach(() => {
    vi.mocked(useLogout).mockReturnValue(buildIdleLogoutMutation());
    vi.mocked(useTenantHost).mockReturnValue(true);
  });

  it("renders a loading skeleton while auth is still resolving", () => {
    vi.mocked(useAuth).mockReturnValue({
      state: { status: AuthStatus.LOADING, user: null, accessToken: null },
      isAuthenticated: false,
      isAuthResolved: false,
      isBrandOwner: false,
      isStaff: false,
      isCreator: false,
      isShopper: false,
      isRider: false,
      isWorkAccount: false,
      hasCrmAccess: false,
      dispatch: vi.fn(),
      logout: vi.fn(),
      updateUser: vi.fn(),
    } as ReturnType<typeof useAuth>);

    render(<DashboardSidebar />);

    expect(screen.getByRole("navigation", { name: "Dashboard" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("shows a Workspace entry pointing at the admin app for a workspace member", () => {
    mockAuth({
      state: {
        status: AuthStatus.AUTHENTICATED,
        user: buildUser({ hasCrmAccess: true }),
        accessToken: "token",
      },
      hasCrmAccess: true,
    });

    render(<DashboardSidebar />);

    expect(screen.getByRole("link", { name: "Workspace" })).toHaveAttribute("href", "/admin");
  });

  it("hides the Workspace entry from a user without a workspace", () => {
    mockAuth({ hasCrmAccess: false });

    render(<DashboardSidebar />);

    expect(screen.queryByRole("link", { name: "Workspace" })).not.toBeInTheDocument();
  });

  it("hides the Workspace entry when the storefront is not on a tenant host", () => {
    vi.mocked(useTenantHost).mockReturnValue(false);
    mockAuth({
      state: {
        status: AuthStatus.AUTHENTICATED,
        user: buildUser({ hasCrmAccess: true }),
        accessToken: "token",
      },
      hasCrmAccess: true,
    });

    render(<DashboardSidebar />);

    expect(screen.queryByRole("link", { name: "Workspace" })).not.toBeInTheDocument();
  });

  it("links a workspace member who is off their tenant host to their workspace address", () => {
    vi.mocked(useTenantHost).mockReturnValue(false);
    mockAuth({
      state: {
        status: AuthStatus.AUTHENTICATED,
        user: buildUser({ hasCrmAccess: true, crmHomeSubdomain: "kastha" }),
        accessToken: "token",
      },
      hasCrmAccess: true,
    });

    render(<DashboardSidebar />);

    expect(screen.getByRole("link", { name: "Workspace" })).toHaveAttribute(
      "href",
      `${window.location.protocol}//kastha.${process.env.NEXT_PUBLIC_TENANT_BASE_DOMAIN ?? "localhost"}${window.location.port ? `:${window.location.port}` : ""}/admin`,
    );
  });

  it("shows Overview as the first item for a brand owner", () => {
    mockAuth({});

    render(<DashboardSidebar />);

    const links = screen.getAllByRole("link");
    expect(links[0]).toHaveAccessibleName("Overview");
    expect(links[0]).toHaveAttribute("href", "/overview");
  });

  it("does not duplicate the tour replay link in the sidebar footer", () => {
    mockAuth({});

    render(<DashboardSidebar />);

    expect(screen.queryByRole("link", { name: "Take the tour" })).not.toBeInTheDocument();
  });

  it("offers a brand owner a Support entry", () => {
    mockAuth({});

    render(<DashboardSidebar />);

    expect(screen.getByRole("link", { name: "Support" })).toHaveAttribute("href", "/support");
  });

  it("offers a shopper a Support entry", () => {
    mockAuth({
      state: {
        status: AuthStatus.AUTHENTICATED,
        user: buildUser({ role: UserRole.CUSTOMER, isCreator: false }),
        accessToken: "token",
      },
      isBrandOwner: false,
    });

    render(<DashboardSidebar />);

    expect(screen.getByRole("link", { name: "Support" })).toHaveAttribute("href", "/support");
  });

  it("marks each brand nav row with its id so the tour can point at it", () => {
    mockAuth({});

    const { container } = render(<DashboardSidebar />);

    for (const sidebarItemId of ["products", "tag-reviews", "orders", "wallet", "profile"]) {
      expect(container.querySelector(`[data-sidebar-item-id="${sidebarItemId}"]`)).not.toBeNull();
    }
  });

  it("marks each muse nav row with its id so the tour can point at it", () => {
    mockAuth({
      state: {
        status: AuthStatus.AUTHENTICATED,
        user: buildUser({ role: UserRole.CUSTOMER, isCreator: true }),
        accessToken: "token",
      },
      isBrandOwner: false,
      isCreator: true,
    });

    const { container } = render(<DashboardSidebar />);

    for (const sidebarItemId of [
      "profile",
      "share",
      "earnings",
      "withdraw",
      "progress",
      "badges",
      "challenges",
    ]) {
      expect(container.querySelector(`[data-sidebar-item-id="${sidebarItemId}"]`)).not.toBeNull();
    }
  });

  it("shows Overview to a shopper who is not an approved muse", () => {
    mockAuth({
      state: {
        status: AuthStatus.AUTHENTICATED,
        user: buildUser({ role: UserRole.CUSTOMER, isCreator: false }),
        accessToken: "token",
      },
      isBrandOwner: false,
      isCreator: false,
    });

    render(<DashboardSidebar />);

    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute("href", "/overview");
  });

  it("hides Share, Earnings and Withdraw from a shopper who is not an approved muse", () => {
    mockAuth({
      state: {
        status: AuthStatus.AUTHENTICATED,
        user: buildUser({ role: UserRole.CUSTOMER, isCreator: false }),
        accessToken: "token",
      },
      isBrandOwner: false,
      isCreator: false,
    });

    render(<DashboardSidebar />);

    expect(screen.getByRole("link", { name: "Profile" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Share" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Earnings" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Withdraw" })).not.toBeInTheDocument();
  });

  it("shows Share, Earnings and Withdraw to an approved muse", () => {
    mockAuth({
      state: {
        status: AuthStatus.AUTHENTICATED,
        user: buildUser({
          role: UserRole.CUSTOMER,
          isCreator: true,
          creatorStatus: CreatorStatus.APPROVED,
        }),
        accessToken: "token",
      },
      isBrandOwner: false,
      isCreator: true,
    });

    render(<DashboardSidebar />);

    expect(screen.getByRole("link", { name: "Share" })).toHaveAttribute("href", "/share");
    expect(screen.getByRole("link", { name: "Earnings" })).toHaveAttribute("href", "/earnings");
    expect(screen.getByRole("link", { name: "Withdraw" })).toHaveAttribute("href", "/withdraw");
  });
});
