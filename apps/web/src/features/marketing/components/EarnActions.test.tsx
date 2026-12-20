import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/features/auth";

import { EarnActions } from "./EarnActions";

vi.mock("@/features/auth", () => ({ useAuth: vi.fn() }));
vi.mock("@/features/creator-dashboard/looks/components/PostModal", () => ({
  PostModal: ({ open }: { open: boolean }) => (open ? <div role="dialog">Composer</div> : null),
}));

const signInAs = (auth: { isAuthenticated: boolean; isShopper: boolean }) => {
  vi.mocked(useAuth).mockReturnValue(auth as ReturnType<typeof useAuth>);
};

describe("EarnActions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("sends a signed-out visitor to sign up", () => {
    signInAs({ isAuthenticated: false, isShopper: false });

    render(<EarnActions />);

    expect(screen.getByRole("link", { name: /Create your account/ })).toHaveAttribute(
      "href",
      "/register",
    );
  });

  it("lets a signed-in member open the composer and see their path to muse", async () => {
    signInAs({ isAuthenticated: true, isShopper: true });

    render(<EarnActions />);

    expect(screen.getByRole("link", { name: "See your path to muse" })).toHaveAttribute(
      "href",
      "/muse/apply",
    );
    await userEvent.click(screen.getByRole("button", { name: /Share your first look/ }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("shows nothing to work accounts that cannot post as members", () => {
    signInAs({ isAuthenticated: true, isShopper: false });

    const { container } = render(<EarnActions />);

    expect(container).toBeEmptyDOMElement();
  });
});
