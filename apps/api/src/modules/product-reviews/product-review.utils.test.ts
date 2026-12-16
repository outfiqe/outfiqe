import { describe, expect, it } from "vitest";

import { AccountStatus } from "#generated/prisma/enums.js";

import type { ProductReviewRow } from "./product-review.types.js";
import { toReviewRecord } from "./product-review.utils.js";

const buildRow = (overrides: Partial<ProductReviewRow> = {}): ProductReviewRow => ({
  id: "review-1",
  productId: "product-1",
  rating: 4,
  title: "Great fit",
  body: "Runs true to size and the fabric feels premium.",
  helpfulCount: 2,
  createdAt: new Date("2026-08-01T00:00:00.000Z"),
  updatedAt: new Date("2026-08-01T00:00:00.000Z"),
  user: {
    id: "user-1",
    name: "Priya Shah",
    handle: "priya-shah",
    avatarUrl: null,
    accountStatus: AccountStatus.ACTIVE,
  },
  images: [{ url: "https://cdn.outfiqe.test/review-1.jpg", imageAsset: null }],
  ...overrides,
});

describe("toReviewRecord", () => {
  it("resolves the images relation to responsive images and the user relation to author", () => {
    const record = toReviewRecord(buildRow(), new Set(), undefined);

    expect(record.author).toEqual({
      id: "user-1",
      name: "Priya Shah",
      handle: "priya-shah",
      avatarUrl: null,
    });
    expect(record.images).toEqual([
      {
        url: "https://cdn.outfiqe.test/review-1.jpg",
        lqip: null,
        width: null,
        height: null,
        sources: [],
      },
    ]);
  });

  it("keeps the rating and text but no identity or photos for an account that is not active", () => {
    const row = buildRow();
    const hiddenRow = { ...row, user: { ...row.user, accountStatus: AccountStatus.SUSPENDED } };

    const record = toReviewRecord(hiddenRow, new Set(), "someone-else");

    expect(record).toMatchObject({ rating: row.rating, body: row.body, images: [] });
    expect(record.author).toEqual({ id: null, name: "Anonymous", handle: null, avatarUrl: null });
    expect(toReviewRecord(hiddenRow, new Set(), "user-1").author.name).toBe("Priya Shah");
  });

  it("marks hasVotedHelpful true only when the viewer's vote set contains this review's id", () => {
    const row = buildRow({ id: "review-42" });

    expect(toReviewRecord(row, new Set(["review-42"]), undefined).hasVotedHelpful).toBe(true);
    expect(toReviewRecord(row, new Set(["some-other-review"]), undefined).hasVotedHelpful).toBe(
      false,
    );
    expect(toReviewRecord(row, new Set(), undefined).hasVotedHelpful).toBe(false);
  });
});
