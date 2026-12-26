import { mswServer } from "@test/integration/msw/server";
import { render } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/features/auth/context/AuthContext";
import { AuthStatus, CreatorStatus, UserRole, type UserSession } from "@/features/auth/types";
import { apiClient, ApiClientError } from "@/shared/lib/apiClient";

import { AccountSetupGuard } from "./AccountSetupGuard";

const routerMock = vi.hoisted(() => ({ replace: vi.fn(), pathname: "/cart" }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: routerMock.replace }),
  usePathname: () => routerMock.pathname,
}));
vi.mock("@/features/auth/context/AuthContext", () => ({ useAuth: vi.fn() }));

const buildUser = (accountSetupRequired: boolean): UserSession => ({
  id: "user-1",
  name: "Ava",
  email: "ava@outfiqe.test",
  avatarUrl: null,
  role: UserRole.CUSTOMER,
  isCreator: false,
  creatorStatus: CreatorStatus.NONE,
  accountSetupRequired,
});

const mockAuth = (accountSetupRequired: boolean, updateUser = vi.fn()) => {
  vi.mocked(useAuth).mockReturnValue({
    isAuthenticated: true,
    isAuthResolved: true,
    isBrandOwner: false,
    isStaff: false,
    isCreator: false,
    isShopper: true,
    isRider: false,
    isWorkAccount: false,
    hasCrmAccess: false,
    state: {
      user: buildUser(accountSetupRequired),
      accessToken: "token",
      status: AuthStatus.AUTHENTICATED,
    },
    dispatch: vi.fn(),
    logout: vi.fn(),
    updateUser,
  });
  return updateUser;
};

beforeEach(() => {
  routerMock.replace.mockReset();
  routerMock.pathname = "/cart";
  window.history.replaceState(null, "", "/cart");
});

describe("AccountSetupGuard", () => {
  it("sends a user who still has to finish setup to the setup page", () => {
    mockAuth(true);

    render(<AccountSetupGuard />);

    expect(routerMock.replace).toHaveBeenCalledWith("/welcome?next=%2Fcart");
  });

  it("leaves the setup page and legal pages alone", () => {
    mockAuth(true);
    routerMock.pathname = "/legal/terms-of-use";

    render(<AccountSetupGuard />);

    expect(routerMock.replace).not.toHaveBeenCalled();
  });

  it("does nothing once setup is complete", () => {
    mockAuth(false);

    render(<AccountSetupGuard />);

    expect(routerMock.replace).not.toHaveBeenCalled();
  });

  it("navigates to setup when the API refuses a request with ACCOUNT_SETUP_REQUIRED", async () => {
    mswServer.use(
      http.get("/api/wishlist", () =>
        HttpResponse.json(
          { success: false, code: "ACCOUNT_SETUP_REQUIRED", message: "Finish setup." },
          { status: 403 },
        ),
      ),
    );
    const updateUser = mockAuth(false);
    render(<AccountSetupGuard />);
    window.history.replaceState(null, "", "/cart?step=2");

    await expect(apiClient.get("/wishlist")).rejects.toBeInstanceOf(ApiClientError);

    expect(updateUser).toHaveBeenCalledWith({ accountSetupRequired: true });
    expect(routerMock.replace).toHaveBeenCalledWith("/welcome?next=%2Fcart%3Fstep%3D2");
  });
});
