import { describe, expect, it } from "vitest";

import { feedPostSchema } from "./exploreFeedSchemas";

const buildRawPost = (overrides: Record<string, unknown> = {}) => ({
  id: "look-1",
  creator: { id: "creator-1", name: "Ram", handle: "ram", isApproved: true, heightCm: null },
  imageUrl: "https://cdn.test/look.jpg",
  images: ["https://cdn.test/look.jpg"],
  layout: "LANDSCAPE",
  category: "OUTFIT",
  caption: null,
  likeCount: 0,
  commentCount: 0,
  saveCount: 0,
  isLiked: false,
  isSaved: false,
  isFollowingCreator: false,
  taggedProducts: [],
  hashtags: [],
  createdAt: "2026-12-01T00:00:00.000Z",
  isTrending: false,
  ...overrides,
});

describe("feedPostSchema photos", () => {
  it("defaults photos to an empty list when an older cached page omits them", () => {
    const parsed = feedPostSchema.parse(buildRawPost());

    expect(parsed.photos).toEqual([]);
  });

  it("keeps each photo's placeholder and dimensions aligned with its image", () => {
    const parsed = feedPostSchema.parse(
      buildRawPost({
        photos: [
          {
            url: "https://cdn.test/look.jpg",
            lqip: "data:image/jpeg;base64,BLUR",
            width: 1200,
            height: 628,
            sources: [],
          },
        ],
      }),
    );

    expect(parsed.photos.map(({ lqip, width, height }) => ({ lqip, width, height }))).toEqual([
      { lqip: "data:image/jpeg;base64,BLUR", width: 1200, height: 628 },
    ]);
  });

  it("accepts the landscape layout and photos without dimensions", () => {
    const parsed = feedPostSchema.parse(
      buildRawPost({ photos: [{ url: "https://cdn.test/look.jpg", lqip: null, sources: [] }] }),
    );

    expect(parsed.layout).toBe("LANDSCAPE");
    expect(parsed.photos[0]?.width).toBeUndefined();
  });
});

describe("feedPostSchema category and discovery status", () => {
  it("keeps the category and an author-only discovery status", () => {
    const parsed = feedPostSchema.parse(
      buildRawPost({ category: "REVIEW", discoveryStatus: "HELD_REVIEW" }),
    );

    expect(parsed.category).toBe("REVIEW");
    expect(parsed.discoveryStatus).toBe("HELD_REVIEW");
  });

  it("accepts a post whose discovery status is hidden from the viewer", () => {
    expect(
      feedPostSchema.parse(buildRawPost({ discoveryStatus: null })).discoveryStatus,
    ).toBeNull();
  });

  it("rejects a post with an unknown category", () => {
    expect(feedPostSchema.safeParse(buildRawPost({ category: "MEME" })).success).toBe(false);
  });
});
