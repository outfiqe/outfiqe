import { ANALYTICS_EVENTS, POST_LAYOUT_ASPECT } from "@outfiqe/utils";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { FeedPost } from "../../feed/api/exploreFeedSchemas";
import { PostDetailModal } from "./PostDetailModal";

const trackEvent = vi.fn();

vi.mock("@/features/analytics/utils/analyticsClient", () => ({
  trackEvent: (...trackedEvent: unknown[]) => trackEvent(...trackedEvent),
}));

const { authState } = vi.hoisted(() => ({ authState: { isWorkAccount: false } }));
vi.mock("@/features/auth/context/AuthContext", () => ({
  useAuth: () => ({
    state: { user: { id: "viewer-1", name: "Viewer" } },
    isWorkAccount: authState.isWorkAccount,
  }),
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
vi.mock("../hooks/useReportTag", () => ({
  useReportTag: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("../hooks/useReportContent", () => ({
  useReportContent: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("../../suggestions/hooks/useFollowCreator", () => ({
  useFollowCreator: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("../../comments/hooks/useLookComments", () => ({
  useLookComments: () => ({
    comments: { isLoading: false, data: undefined },
    draft: "",
    setDraft: vi.fn(),
    submitComment: vi.fn(),
  }),
}));
vi.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("./PostCarousel", () => ({
  PostCarousel: ({ placeholderLqips }: { placeholderLqips?: (string | null)[] }) => (
    <div data-testid="post-carousel" data-placeholder-lqips={JSON.stringify(placeholderLqips)} />
  ),
}));
vi.mock("@outfiqe/design-system", () => ({
  CheriqIcon: ({ className }: { className?: string }) => <svg className={className} />,
  Modal: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Skeleton: ({ className }: { className?: string }) => <div className={className} />,
  Tooltip: ({ children }: { children: ReactNode }) => <>{children}</>,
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

afterEach(() => {
  authState.isWorkAccount = false;
});

describe("PostDetailModal analytics", () => {
  it("records one look view with its creator", () => {
    trackEvent.mockClear();
    const post = aPost();

    const { rerender } = render(<PostDetailModal post={post} onClose={vi.fn()} />);
    rerender(<PostDetailModal post={post} onClose={vi.fn()} />);

    expect(trackEvent).toHaveBeenCalledTimes(1);
    expect(trackEvent).toHaveBeenCalledWith(ANALYTICS_EVENTS.LOOK_DETAIL_VIEW, {
      look_id: "look-1",
      creator_id: "creator-1",
    });
  });
});

describe("PostDetailModal photo pane", () => {
  it("sizes the photo pane from the post's layout aspect", () => {
    render(<PostDetailModal post={aPost({ layout: "LANDSCAPE" })} onClose={vi.fn()} />);

    const photoRow = document.querySelector<HTMLElement>("[style*='--post-photo-aspect']");

    expect(photoRow?.style.getPropertyValue("--post-photo-aspect")).toBe(
      String(POST_LAYOUT_ASPECT.LANDSCAPE),
    );
  });

  it("hands each photo's blur placeholder to the carousel", () => {
    const lqip = "data:image/webp;base64,BLUR";
    render(
      <PostDetailModal
        post={aPost({
          images: ["https://cdn.test/look.jpg"],
          photos: [
            { url: "https://cdn.test/look.jpg", lqip, width: 1200, height: 628, sources: [] },
          ],
        })}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByTestId("post-carousel")).toHaveAttribute(
      "data-placeholder-lqips",
      JSON.stringify([lqip]),
    );
  });
});

describe("PostDetailModal category and discovery note", () => {
  it("shows the post's category", () => {
    render(<PostDetailModal post={aPost({ category: "STYLING_IDEA" })} onClose={vi.fn()} />);

    expect(screen.getByText("Styling idea")).toBeInTheDocument();
  });

  it("explains a held post to its own author", () => {
    render(
      <PostDetailModal
        post={aPost({
          creator: {
            id: "viewer-1",
            handle: "viewer",
            name: "Viewer",
            isApproved: false,
            heightCm: null,
          },
          discoveryStatus: "HELD_REVIEW",
        })}
        onClose={vi.fn()}
      />,
    );

    expect(
      screen.getByText("This post is being reviewed and is only visible to you."),
    ).toBeInTheDocument();
  });

  it("shows no discovery note to other viewers", () => {
    render(<PostDetailModal post={aPost({ discoveryStatus: "HELD_REVIEW" })} onClose={vi.fn()} />);

    expect(screen.queryByText(/only visible to you/)).not.toBeInTheDocument();
  });
});

describe("PostDetailModal caption spacing", () => {
  it("adds a divider above the actions row when there is a caption", () => {
    render(<PostDetailModal post={aPost({ caption: "Streetwear fit" })} onClose={vi.fn()} />);

    const actionsRow = screen.getByRole("button", { name: "Stash drop" }).parentElement
      ?.parentElement;

    expect(actionsRow).toHaveClass("border-t");
    expect(actionsRow).toHaveClass("mt-2.5");
  });

  it("omits the extra divider and spacing when there is no caption or tagged products", () => {
    render(<PostDetailModal post={aPost({ caption: null })} onClose={vi.fn()} />);

    const actionsRow = screen.getByRole("button", { name: "Stash drop" }).parentElement
      ?.parentElement;

    expect(actionsRow).not.toHaveClass("border-t");
    expect(actionsRow).not.toHaveClass("mt-2.5");
  });
});

describe("PostDetailModal for a staff or rider viewer", () => {
  it("hides follow, report, and the comment compose form, and disables like", () => {
    authState.isWorkAccount = true;
    render(<PostDetailModal post={aPost({ likeCount: 5 })} onClose={vi.fn()} />);

    expect(screen.queryByRole("button", { name: "Follow" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Drop options" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "5" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Stash drop" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.queryByRole("button", { name: "Drop" })).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Add a chime…")).not.toBeInTheDocument();
  });
});
