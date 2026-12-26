import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { CreatorPostThumbnail } from "@/features/creator-profile/components/CreatorPostThumbnail";
import type { FeedPost } from "@/features/explore";

beforeAll(() => {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
});

const buildPost = (overrides: Partial<FeedPost> = {}): FeedPost => ({
  id: "post-1",
  creator: {
    id: "creator-1",
    name: "Ava Martinez",
    handle: "ava",
    isApproved: true,
    heightCm: null,
  },
  imageUrl: "https://cdn.test/post-1.jpg",
  images: ["https://cdn.test/post-1.jpg"],
  layout: "PORTRAIT",
  category: "OUTFIT",
  caption: "Winter layers done right",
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
  createdAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

describe("CreatorPostThumbnail", () => {
  it("calls onClick when the thumbnail is activated", async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(<CreatorPostThumbnail post={buildPost()} onClick={onClick} />);

    await user.click(screen.getByRole("button", { name: "Winter layers done right" }));

    expect(onClick).toHaveBeenCalledOnce();
  });

  it("falls back to a generic label when there's no caption", () => {
    render(<CreatorPostThumbnail post={buildPost({ caption: null })} onClick={vi.fn()} />);

    expect(screen.getByRole("button", { name: "View drop" })).toBeInTheDocument();
  });

  it("renders the caption text when present", () => {
    render(
      <CreatorPostThumbnail
        post={buildPost({ caption: "Winter layers done right" })}
        onClick={vi.fn()}
      />,
    );

    expect(screen.getByText("Winter layers done right")).toBeInTheDocument();
  });

  it("shows the post-actions menu only when it's the owner's profile with handlers provided", () => {
    render(
      <CreatorPostThumbnail
        post={buildPost()}
        onClick={vi.fn()}
        isOwnProfile
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Drop options" })).toBeInTheDocument();
  });

  it("hides the post-actions menu on someone else's profile", () => {
    render(<CreatorPostThumbnail post={buildPost()} onClick={vi.fn()} isOwnProfile={false} />);

    expect(screen.queryByRole("button", { name: "Drop options" })).not.toBeInTheDocument();
  });

  it("hides the post-actions menu when isOwnProfile is true but no handlers are given", () => {
    render(<CreatorPostThumbnail post={buildPost()} onClick={vi.fn()} isOwnProfile />);

    expect(screen.queryByRole("button", { name: "Drop options" })).not.toBeInTheDocument();
  });

  it.each([
    ["PORTRAIT", "0.8"],
    ["SQUARE", "1"],
    ["TALL", String(9 / 16)],
  ] as const)("renders the %s layout at aspect ratio %s", (layout, aspectRatio) => {
    render(<CreatorPostThumbnail post={buildPost({ layout })} onClick={vi.fn()} />);

    const button = screen.getByRole("button", { name: "Winter layers done right" });
    expect(button.parentElement).toHaveStyle({ aspectRatio });
  });

  it("explains a post held for a new account to its author on their own profile", () => {
    render(
      <CreatorPostThumbnail
        post={buildPost({ discoveryStatus: "HELD_NEW_ACCOUNT" })}
        onClick={vi.fn()}
        isOwnProfile
      />,
    );

    expect(
      screen.getByText(
        "Only your followers and profile visitors see this for now. New accounts join Explore after their first week.",
      ),
    ).toBeInTheDocument();
  });

  it("does not show a discovery note on someone else's profile", () => {
    render(
      <CreatorPostThumbnail
        post={buildPost({ discoveryStatus: "HELD_NEW_ACCOUNT" })}
        onClick={vi.fn()}
      />,
    );

    expect(screen.queryByText(/join Explore/)).not.toBeInTheDocument();
  });
});
