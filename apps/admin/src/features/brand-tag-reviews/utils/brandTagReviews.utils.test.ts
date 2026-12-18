import { describe, expect, it } from "vitest";

import type { BrandTagReview } from "../api/brandTagReviewsSchemas";
import {
  buildRejectTagInput,
  describeApprovalSource,
  describeTaggedProduct,
  isLiveTag,
  isRejectionNoteRequired,
} from "./brandTagReviews.utils";

const tagReview = (overrides: Partial<BrandTagReview> = {}): BrandTagReview => ({
  id: "t-1",
  lookId: "l-1",
  lookImageUrl: "https://cdn.example/look.jpg",
  submittedAt: "2026-12-01T00:00:00.000Z",
  reviewedAt: null,
  reviewStatus: "PENDING",
  approvalSource: null,
  rejectionReason: null,
  rejectionNote: null,
  sizeWorn: null,
  isVerifiedBuyer: false,
  isTrustedCreator: false,
  creator: { id: "c-1", name: "Asha", handle: "asha" },
  product: { id: "p-1", name: "Linen shirt" },
  ...overrides,
});

describe("describeTaggedProduct", () => {
  it("names the product alone when no size was recorded", () => {
    expect(describeTaggedProduct(tagReview())).toBe("Linen shirt");
  });

  it("adds the size the muse wore", () => {
    expect(describeTaggedProduct(tagReview({ sizeWorn: "M" }))).toBe("Linen shirt · size M");
  });
});

describe("describeApprovalSource", () => {
  it("says nothing for a tag that was never approved", () => {
    expect(describeApprovalSource(tagReview())).toBeNull();
  });

  it("explains an automatic approval", () => {
    expect(describeApprovalSource(tagReview({ approvalSource: "TRUSTED_CREATOR" }))).toBe(
      "Approved automatically: trusted muse",
    );
  });
});

describe("rejection input", () => {
  it("requires a note only for the Other reason", () => {
    expect(isRejectionNoteRequired("OTHER")).toBe(true);
    expect(isRejectionNoteRequired("NOT_OUR_PRODUCT")).toBe(false);
  });

  it("refuses Other without a note", () => {
    expect(buildRejectTagInput("OTHER", "   ")).toBeNull();
  });

  it("leaves the note out when it is blank", () => {
    expect(buildRejectTagInput("NOT_OUR_PRODUCT", "  ")).toEqual({ reason: "NOT_OUR_PRODUCT" });
  });

  it("trims the note it sends", () => {
    expect(buildRejectTagInput("OTHER", "  wrong colour ")).toEqual({
      reason: "OTHER",
      note: "wrong colour",
    });
  });
});

describe("isLiveTag", () => {
  it("is true only for approved tags", () => {
    expect(isLiveTag(tagReview({ reviewStatus: "APPROVED" }))).toBe(true);
    expect(isLiveTag(tagReview({ reviewStatus: "PENDING" }))).toBe(false);
  });
});
