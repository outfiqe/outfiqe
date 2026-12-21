import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth, useLogout } from "@/features/auth";
import { AuthStatus, CreatorStatus, UserRole, type UserSession } from "@/features/auth/types";
import { ADMIN_URL } from "@/features/auth/utils/getDefaultRoute";
import { useTenantHost } from "@/shared/hooks/useTenantHost";

import { AccountMenu } from "./AccountMenu";

vi.mock("@/features/auth", () => ({
  useAuth: vi.fn(),
  useLogout: vi.fn(),
}));

vi.mock("@/shared/hooks/useTenantHost", () => ({
  useTenantHost: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

const buildUser = (overrides: Partial<UserSession> = {}): UserSession => ({
  id: "user-1",
  name: "Ada Lovelace",
  email: "ada@outfiqe.test",
  avatarUrl: null,
  role: UserRole.CUSTOMER,
  isCreator: false,
  creatorStatus: CreatorStatus.NONE,
  ...overrides,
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

const mockAuth = (overrides: Partial<ReturnType<typeof useAuth>>) => {
  vi.mocked(useAuth).mockReturnValue({
    state: { status: AuthStatus.UNAUTHENTICATED, user: null, accessToken: null },
    isAuthenticated: false,
    isAuthResolved: true,
    isBrandOwner: false,
    isStaff: false,
    isCreator: false,
    hasCrmAccess: false,
    dispatch: vi.fn(),
    logout: vi.fn(),
    updateUser: vi.fn(),
    ...overrides,
  } as ReturnType<typeof useAuth>);
};

describe("AccountMenu", () => {
  beforeEach(() => {
    vi.mocked(useLogout).mockReturnValue(buildIdleLogoutMutation());
    vi.mocked(useTenantHost).mockReturnValue(true);
  });

  it("renders a skeleton placeholder, not empty space, while the session is still resolving", () => {
    mockAuth({
      state: { status: AuthStatus.LOADING, user: null, accessToken: null },
      isAuthResolved: false,
    });

    const { container } = render(<AccountMenu />);

    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
  });

  it("also shows the skeleton before auth has even started resolving", () => {
    mockAuth({
      state: { status: AuthStatus.IDLE, user: null, accessToken: null },
      isAuthResolved: false,
    });

    const { container } = render(<AccountMenu />);

    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
  });

  it("signs the user out from the menu, showing a pending label while it runs", async () => {
    const mutate = vi.fn();
    vi.mocked(useLogout).mockReturnValue({ ...buildIdleLogoutMutation(), mutate });
    mockAuth({
      state: { status: AuthStatus.AUTHENTICATED, user: buildUser(), accessToken: "token" },
      isAuthenticated: true,
    });

    const { rerender } = render(<AccountMenu />);
    screen.getByRole("button", { name: "Sign out" }).click();
    expect(mutate).toHaveBeenCalledOnce();

    vi.mocked(useLogout).mockReturnValue({
      ...buildIdleLogoutMutation(),
      isPending: true,
      isIdle: false,
      status: "pending",
    } as ReturnType<typeof useLogout>);
    rerender(<AccountMenu />);
    expect(screen.getByRole("button", { name: "Signing out…" })).toBeDisabled();
  });

  it("links a signed-in shopper's avatar and Dashboard entry to their profile", () => {
    const user = buildUser();
    mockAuth({
      state: { status: AuthStatus.AUTHENTICATED, user, accessToken: "token" },
      isAuthenticated: true,
    });

    render(<AccountMenu />);

    const profileLinks = screen.getAllByRole("link", { name: /Your account|Dashboard/ });
    expect(profileLinks.every((link) => link.getAttribute("href") === "/profile")).toBe(true);
  });

  it("sends a muse's avatar and Dashboard entry to the overview page", () => {
    const creator = buildUser({ isCreator: true });
    mockAuth({
      state: { status: AuthStatus.AUTHENTICATED, user: creator, accessToken: "token" },
      isAuthenticated: true,
      isCreator: true,
    });

    render(<AccountMenu />);

    const dashboardLinks = screen.getAllByRole("link", { name: /Your account|Dashboard/ });
    expect(dashboardLinks.length).toBeGreaterThan(0);
    expect(dashboardLinks.every((link) => link.getAttribute("href") === "/overview")).toBe(true);
  });

  it("sends a brand owner's Dashboard entry to the overview page", () => {
    const brandOwner = buildUser({ role: UserRole.BRAND_OWNER });
    mockAuth({
      state: { status: AuthStatus.AUTHENTICATED, user: brandOwner, accessToken: "token" },
      isAuthenticated: true,
      isBrandOwner: true,
    });

    render(<AccountMenu />);

    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/overview");
  });

  it("sends a rider to their visits and leaves out shopper links", () => {
    const rider = buildUser({ role: UserRole.RIDER });
    mockAuth({
      state: { status: AuthStatus.AUTHENTICATED, user: rider, accessToken: "token" },
      isAuthenticated: true,
      isRider: true,
    });

    render(<AccountMenu />);

    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/rider");
    expect(screen.queryByRole("link", { name: "Your stash" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Become a muse" })).not.toBeInTheDocument();
  });

  it("does not offer a muse a way to switch to muse mode", () => {
    const creator = buildUser({ isCreator: true, creatorStatus: CreatorStatus.APPROVED });
    mockAuth({
      state: { status: AuthStatus.AUTHENTICATED, user: creator, accessToken: "token" },
      isAuthenticated: true,
      isCreator: true,
    });

    render(<AccountMenu />);

    expect(screen.queryByText(/switch to muse mode/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Become a muse" })).not.toBeInTheDocument();
  });

  it("offers a non-creator shopper the Become a muse link", () => {
    const shopper = buildUser();
    mockAuth({
      state: { status: AuthStatus.AUTHENTICATED, user: shopper, accessToken: "token" },
      isAuthenticated: true,
    });

    render(<AccountMenu />);

    expect(screen.getByRole("link", { name: "Become a muse" })).toHaveAttribute("href", "/profile");
  });

  it("offers a Workspace link to a tenant user who belongs to a workspace", () => {
    const brandOwner = buildUser({ role: UserRole.BRAND_OWNER, hasCrmAccess: true });
    mockAuth({
      state: { status: AuthStatus.AUTHENTICATED, user: brandOwner, accessToken: "token" },
      isAuthenticated: true,
      isBrandOwner: true,
      hasCrmAccess: true,
    });

    render(<AccountMenu />);

    expect(screen.getByRole("link", { name: "Workspace" })).toHaveAttribute("href", ADMIN_URL);
  });

  it("hides the Workspace link from a user without a workspace", () => {
    const brandOwner = buildUser({ role: UserRole.BRAND_OWNER });
    mockAuth({
      state: { status: AuthStatus.AUTHENTICATED, user: brandOwner, accessToken: "token" },
      isAuthenticated: true,
      isBrandOwner: true,
    });

    render(<AccountMenu />);

    expect(screen.queryByRole("link", { name: "Workspace" })).not.toBeInTheDocument();
  });

  it("links a workspace member who is off their tenant host to their workspace address", () => {
    vi.mocked(useTenantHost).mockReturnValue(false);
    const brandOwner = buildUser({
      role: UserRole.BRAND_OWNER,
      hasCrmAccess: true,
      crmHomeSubdomain: "kastha",
    });
    mockAuth({
      state: { status: AuthStatus.AUTHENTICATED, user: brandOwner, accessToken: "token" },
      isAuthenticated: true,
      isBrandOwner: true,
      hasCrmAccess: true,
    });

    render(<AccountMenu />);

    expect(screen.getByRole("link", { name: "Workspace" }).getAttribute("href")).toMatch(
      /^https?:\/\/kastha\..+\/admin$/,
    );
  });

  it("hides the Workspace link when the storefront is not on a tenant host", () => {
    vi.mocked(useTenantHost).mockReturnValue(false);
    const brandOwner = buildUser({ role: UserRole.BRAND_OWNER, hasCrmAccess: true });
    mockAuth({
      state: { status: AuthStatus.AUTHENTICATED, user: brandOwner, accessToken: "token" },
      isAuthenticated: true,
      isBrandOwner: true,
      hasCrmAccess: true,
    });

    render(<AccountMenu />);

    expect(screen.queryByRole("link", { name: "Workspace" })).not.toBeInTheDocument();
  });

  it("sends an admin straight to the admin app instead of the creator/business dashboard", () => {
    const admin = buildUser({ role: UserRole.ADMIN });
    mockAuth({
      state: { status: AuthStatus.AUTHENTICATED, user: admin, accessToken: "token" },
      isAuthenticated: true,
      isStaff: true,
    });

    render(<AccountMenu />);

    const adminLinks = screen.getAllByRole("link", { name: "Dashboard" });
    expect(adminLinks).toHaveLength(2);
    for (const link of adminLinks) {
      expect(link).toHaveAttribute("href", ADMIN_URL);
    }
  });
});
