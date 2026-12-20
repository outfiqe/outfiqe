import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/features/auth/context/AuthContext";
import { AuthStatus, CreatorStatus, UserRole } from "@/features/auth/types";

import { useExploreAuthGate } from "../hooks/useExploreAuthGate";
import { AddPostButton } from "./AddPostButton";

vi.mock("@/features/auth/context/AuthContext", () => ({
  useAuth: vi.fn(),
}));
vi.mock("../hooks/useExploreAuthGate", () => ({
  useExploreAuthGate: vi.fn(),
}));
vi.mock("@/features/creator-dashboard/looks/components/PostModal", () => ({
  PostModal: ({ open }: { open: boolean }) => (open ? <div>post-modal</div> : null),
}));

const goToSignIn = vi.fn();

const mockAuth = (role: UserRole, creatorStatus: CreatorStatus) => {
  vi.mocked(useAuth).mockReturnValue({
    isShopper: role === UserRole.CUSTOMER,
    state: {
      status: AuthStatus.AUTHENTICATED,
      user: { id: "u1", role, creatorStatus },
      accessToken: "t",
    },
  } as ReturnType<typeof useAuth>);
};

const mockAuthGate = (isAuthenticated: boolean) => {
  vi.mocked(useExploreAuthGate).mockReturnValue({
    isAuthenticated,
    isAuthResolved: true,
    viewerId: null,
    goToSignIn,
    gated: vi.fn(),
  } as ReturnType<typeof useExploreAuthGate>);
};

beforeEach(() => {
  goToSignIn.mockClear();
  mockAuthGate(true);
});

describe("AddPostButton", () => {
  it.each([UserRole.BRAND_OWNER, UserRole.ADMIN, UserRole.TENANT_STAFF, UserRole.RIDER])(
    "renders nothing for a %s account",
    (role) => {
      mockAuth(role, CreatorStatus.NONE);

      const { container } = render(<AddPostButton />);

      expect(container).toBeEmptyDOMElement();
    },
  );

  it("opens the composer for a member who is not a muse", async () => {
    mockAuth(UserRole.CUSTOMER, CreatorStatus.NONE);

    render(<AddPostButton />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Add a drop" }));

    expect(screen.getByText("post-modal")).toBeInTheDocument();
    expect(screen.queryByText("Become a muse")).not.toBeInTheDocument();
  });

  it("opens the composer for a member with a pending muse application", async () => {
    mockAuth(UserRole.CUSTOMER, CreatorStatus.PENDING);

    render(<AddPostButton />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Add a drop" }));

    expect(screen.getByText("post-modal")).toBeInTheDocument();
  });

  it("opens the composer for an approved muse", async () => {
    mockAuth(UserRole.CUSTOMER, CreatorStatus.APPROVED);

    render(<AddPostButton />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Add a drop" }));

    expect(screen.getByText("post-modal")).toBeInTheDocument();
  });

  it("sends a signed-out visitor to sign in instead of opening the composer", async () => {
    vi.mocked(useAuth).mockReturnValue({
      isShopper: false,
      state: { status: AuthStatus.UNAUTHENTICATED, user: null, accessToken: null },
    } as ReturnType<typeof useAuth>);
    mockAuthGate(false);

    render(<AddPostButton />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Add a drop" }));

    expect(goToSignIn).toHaveBeenCalledOnce();
    expect(screen.queryByText("post-modal")).not.toBeInTheDocument();
  });

  const LIFTED_FAB_CLASS = "bottom-[calc(9rem+env(safe-area-inset-bottom))]";
  const DEFAULT_FAB_CLASS = "bottom-[calc(5.5rem+env(safe-area-inset-bottom))]";

  it("lifts the FAB above the chat launcher when the viewer is signed in", () => {
    mockAuth(UserRole.CUSTOMER, CreatorStatus.APPROVED);

    render(<AddPostButton />);

    expect(screen.getByRole("button", { name: "Add a drop" })).toHaveClass(LIFTED_FAB_CLASS);
  });

  it("keeps the default FAB position when there is no session (no chat launcher on screen)", () => {
    vi.mocked(useAuth).mockReturnValue({
      isShopper: false,
      state: { status: AuthStatus.UNAUTHENTICATED, user: null, accessToken: null },
    } as ReturnType<typeof useAuth>);
    mockAuthGate(false);

    render(<AddPostButton />);

    const button = screen.getByRole("button", { name: "Add a drop" });
    expect(button).toHaveClass(DEFAULT_FAB_CLASS);
    expect(button).not.toHaveClass(LIFTED_FAB_CLASS);
  });
});
