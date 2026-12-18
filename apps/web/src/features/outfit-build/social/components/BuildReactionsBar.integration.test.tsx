import { createTranslatedQueryWrapper } from "@test/integration/translationsWrapper";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/features/auth";

import type { PublicBuildCard } from "../api/outfitSocialSchemas";
import { BuildReactionsBar } from "./BuildReactionsBar";

vi.mock("@/features/auth", () => ({ useAuth: vi.fn() }));

const build: PublicBuildCard = {
  id: "outfit-1",
  title: "Wedding look",
  previewImageUrls: [],
  coverPhotos: [],
  itemCount: 3,
  total: 9000,
  isFullyAvailable: true,
  contributors: [],
  likeCount: 7,
  saveCount: 2,
  commentCount: 0,
  isLiked: false,
  isSaved: false,
  madePublicAt: null,
};

const mockAuth = (auth: { isAuthenticated: boolean; isWorkAccount: boolean }) =>
  vi.mocked(useAuth).mockReturnValue(auth as ReturnType<typeof useAuth>);

const renderBar = () => {
  const { Wrapper } = createTranslatedQueryWrapper();
  return render(<BuildReactionsBar build={build} />, { wrapper: Wrapper });
};

beforeEach(() => vi.mocked(useAuth).mockReset());

describe("BuildReactionsBar", () => {
  it("offers like and stash to a signed-in shopper", () => {
    mockAuth({ isAuthenticated: true, isWorkAccount: false });

    renderBar();

    expect(screen.getByRole("button", { name: /cheriq/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /stash/i })).toBeInTheDocument();
  });

  it("offers a sign-in link to a signed-out visitor", () => {
    mockAuth({ isAuthenticated: false, isWorkAccount: false });

    renderBar();

    expect(screen.getByRole("link")).toHaveAttribute("href", expect.stringContaining("/login"));
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows only the like count, with no controls, to a staff or rider account", () => {
    mockAuth({ isAuthenticated: true, isWorkAccount: true });

    renderBar();

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText("7 cheriqs")).toBeInTheDocument();
  });
});
