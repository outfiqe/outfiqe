import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { FeedPost } from "../../feed/api/exploreFeedSchemas";
import { PostCard } from "./PostCard";

const { authState } = vi.hoisted(() => ({ authState: { isWorkAccount: false } }));
vi.mock("@/features/auth/context/AuthContext", () => ({
  useAuth: () => ({ state: { user: { id: "viewer-1" } }, isWorkAccount: authState.isWorkAccount }),
}));
vi.mock("@/features/pwa", () => ({ shareOrCopyLink: vi.fn() }));
vi.mock("../../hooks/useExploreAuthGate", () => ({
  useExploreAuthGate: () => ({ isAuthenticated: true, gated: (action: () => void) => action() }),
}));
vi.mock("../hooks/useLikeLook", () => ({
  useLikeLook: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("../hooks/useSaveLook", () => ({
  useSaveLook: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("../hooks/useReportContent", () => ({
  useReportContent: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("../hooks/useReportTag", () => ({
  useReportTag: () => ({ mutate: vi.fn(), isPending: false }),
}));
const { followMutationState } = vi.hoisted(() => ({
  followMutationState: { isPending: false },
}));
vi.mock("../../suggestions/hooks/useFollowCreator", () => ({
  useFollowCreator: () => ({ mutate: vi.fn(), isPending: followMutationState.isPending }),
}));
vi.mock("../../comments/hooks/useLookComments", () => ({
  useLookComments: () => ({
    comments: { isLoading: false, data: undefined },
    draft: "",
    setDraft: vi.fn(),
    submitComment: vi.fn(),
  }),
}));
vi.mock("../hooks/useRecordLookView", () => ({ useRecordLookView: () => ({ current: null }) }));
vi.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

const aPost = (overrides: Partial<FeedPost> = {}): FeedPost =>
  ({
    id: "look-1",
    creator: {
      id: "creator-1",
      handle: "ram-shrestha",
      name: "Ram Shrestha",
      isApproved: true,
      heightCm: null,
    },
    imageUrl: "",
    images: [],
    layout: "PORTRAIT",
    category: "OUTFIT",
    caption: null,
    likeCount: 0,
    commentCount: 0,
    saveCount: 0,
    isLiked: false,
    isSaved: false,
    isFollowingCreator: false,
    isTrending: false,
    taggedProducts: [],
    hashtags: [],
    photos: [],
    createdAt: new Date().toISOString(),
    ...overrides,
  }) as FeedPost;

beforeAll(() => {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
  vi.stubGlobal(
    "IntersectionObserver",
    class IntersectionObserverStub {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  followMutationState.isPending = false;
  authState.isWorkAccount = false;
});

describe("PostCard caption spacing", () => {
  it("adds a divider above the actions row when there is a caption", () => {
    render(<PostCard post={aPost({ caption: "Streetwear fit" })} onOpenComments={vi.fn()} />);

    const actionsRow = screen.getByRole("button", { name: "Stash drop" }).parentElement
      ?.parentElement;

    expect(actionsRow).toHaveClass("border-t");
    expect(actionsRow).toHaveClass("mt-2.5");
  });

  it("omits the extra divider and spacing when there is no caption or tagged products", () => {
    render(<PostCard post={aPost({ caption: null })} onOpenComments={vi.fn()} />);

    const actionsRow = screen.getByRole("button", { name: "Stash drop" }).parentElement
      ?.parentElement;

    expect(actionsRow).not.toHaveClass("border-t");
    expect(actionsRow).not.toHaveClass("mt-2.5");
  });
});

describe("PostCard follow button", () => {
  it("disables the follow button while a follow toggle is already in flight", () => {
    followMutationState.isPending = true;
    render(<PostCard post={aPost()} onOpenComments={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Follow" })).toBeDisabled();
  });

  it("stays enabled once no follow toggle is in flight", () => {
    render(<PostCard post={aPost()} onOpenComments={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Follow" })).toBeEnabled();
  });
});

describe("PostCard for a staff or rider viewer", () => {
  it("opens the post when the comment button is pressed", () => {
    const openComments = vi.fn();
    render(<PostCard post={aPost({ commentCount: 3 })} onOpenComments={openComments} />);

    fireEvent.click(screen.getByRole("button", { name: /3/ }));

    expect(openComments).toHaveBeenCalledOnce();
  });

  it("hides follow and report, disables like, and hides the comment trigger", () => {
    authState.isWorkAccount = true;
    render(<PostCard post={aPost({ likeCount: 5, commentCount: 3 })} onOpenComments={vi.fn()} />);

    expect(screen.queryByRole("button", { name: "Follow" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Drop options" })).not.toBeInTheDocument();

    const likeButton = screen.getByRole("button", { name: "5" });
    expect(likeButton).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Stash drop" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );

    expect(screen.queryByRole("button", { name: "3" })).not.toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
  });
});
