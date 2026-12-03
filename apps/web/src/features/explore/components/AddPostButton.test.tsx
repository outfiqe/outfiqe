import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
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
vi.mock("@/features/creator-dashboard/components/ApplyAsCreatorButton", () => ({
  ApplyAsCreatorButton: ({ label = "apply" }: { label?: string }) => (
    <button type="button">{label}</button>
  ),
}));
vi.mock("@outfiqe/design-system", () => ({
  Modal: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

const mockAuth = (role: UserRole, creatorStatus: CreatorStatus) => {
  vi.mocked(useAuth).mockReturnValue({
    state: {
      status: AuthStatus.AUTHENTICATED,
      user: { id: "u1", role, creatorStatus },
      accessToken: "t",
    },
  } as ReturnType<typeof useAuth>);
};

beforeEach(() => {
  vi.mocked(useExploreAuthGate).mockReturnValue({
    isAuthenticated: true,
    isAuthResolved: true,
    viewerId: null,
    goToSignIn: vi.fn(),
    gated: vi.fn(),
  } as ReturnType<typeof useExploreAuthGate>);
});

describe("AddPostButton", () => {
  it("renders nothing for a brand owner", () => {
    mockAuth(UserRole.BRAND_OWNER, CreatorStatus.NONE);

    const { container } = render(<AddPostButton />);

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("button", { name: "Add a drop" })).not.toBeInTheDocument();
  });

  it("renders nothing for a platform admin", () => {
    mockAuth(UserRole.ADMIN, CreatorStatus.NONE);

    const { container } = render(<AddPostButton />);

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("button", { name: "Add a drop" })).not.toBeInTheDocument();
  });

  it("shows the drop button for an approved muse", () => {
    mockAuth(UserRole.CUSTOMER, CreatorStatus.APPROVED);

    render(<AddPostButton />);

    expect(screen.getByRole("button", { name: "Add a drop" })).toBeInTheDocument();
  });

  const LIFTED_FAB_CLASS = "bottom-[calc(9rem+env(safe-area-inset-bottom))]";
  const DEFAULT_FAB_CLASS = "bottom-[calc(5.5rem+env(safe-area-inset-bottom))]";

  it("lifts the FAB above the chat launcher when the viewer is signed in", () => {
    mockAuth(UserRole.CUSTOMER, CreatorStatus.APPROVED);

    render(<AddPostButton />);

    expect(screen.getByRole("button", { name: "Add a drop" })).toHaveClass(LIFTED_FAB_CLASS);
  });

  it("keeps the default FAB position when there is no session (no chat launcher on screen)", () => {
    mockAuth(UserRole.CUSTOMER, CreatorStatus.APPROVED);
    vi.mocked(useExploreAuthGate).mockReturnValue({
      isAuthenticated: false,
      isAuthResolved: true,
      viewerId: null,
      goToSignIn: vi.fn(),
      gated: vi.fn(),
    } as ReturnType<typeof useExploreAuthGate>);

    render(<AddPostButton />);

    const button = screen.getByRole("button", { name: "Add a drop" });
    expect(button).toHaveClass(DEFAULT_FAB_CLASS);
    expect(button).not.toHaveClass(LIFTED_FAB_CLASS);
  });

  it.each([
    [CreatorStatus.NONE, "apply"],
    [CreatorStatus.PENDING, "View application"],
    [CreatorStatus.REJECTED, "See details"],
  ])(
    "shows the right way into the application for a %s shopper",
    (creatorStatus, expectedActionLabel) => {
      mockAuth(UserRole.CUSTOMER, creatorStatus);
      render(<AddPostButton />);

      fireEvent.click(screen.getByRole("button", { name: "Add a drop" }));

      expect(screen.getByRole("button", { name: expectedActionLabel })).toBeInTheDocument();
    },
  );
});
