import { describe, expect, it } from "vitest";

import type { BrandOutfitOffer } from "../api/brandOutfitOffersSchemas";
import {
  canCancelOffer,
  describeOfferDeadline,
  describeOfferRefund,
  isAwaitingPayment,
} from "./brandOutfitOffers.utils";

const offer = (overrides: Partial<BrandOutfitOffer> = {}): BrandOutfitOffer => ({
  id: "o-1",
  outfitId: "b-1",
  outfitTitle: "Summer set",
  creator: { id: "c-1", name: "Asha", handle: "asha" },
  amount: 5000,
  note: null,
  status: "AWAITING_RESPONSE",
  refundStatus: "NOT_NEEDED",
  acceptBy: "2026-12-10T00:00:00.000Z",
  postBy: "2026-12-20T00:00:00.000Z",
  releaseAt: "2026-12-30T00:00:00.000Z",
  createdAt: "2026-12-01T00:00:00.000Z",
  ...overrides,
});

describe("canCancelOffer", () => {
  it("allows cancelling only while the muse has not answered", () => {
    expect(canCancelOffer(offer())).toBe(true);
    expect(canCancelOffer(offer({ status: "ACCEPTED" }))).toBe(false);
  });
});

describe("isAwaitingPayment", () => {
  it("is true only before the payment completes", () => {
    expect(isAwaitingPayment(offer({ status: "PAYMENT_PENDING" }))).toBe(true);
    expect(isAwaitingPayment(offer())).toBe(false);
  });
});

describe("describeOfferDeadline", () => {
  it("names the answer deadline while waiting", () => {
    expect(describeOfferDeadline(offer())).toMatch(/^The muse answers by /);
  });

  it("names the drop deadline once accepted", () => {
    expect(describeOfferDeadline(offer({ status: "ACCEPTED" }))).toMatch(
      /^The muse drops the look by /,
    );
  });

  it("names the release date once dropped", () => {
    expect(describeOfferDeadline(offer({ status: "POSTED" }))).toMatch(/^Money is released on /);
  });

  it("has nothing to say once the offer is closed", () => {
    expect(describeOfferDeadline(offer({ status: "DECLINED" }))).toBeNull();
  });

  it("has nothing to say when the date is missing", () => {
    expect(describeOfferDeadline(offer({ acceptBy: null }))).toBeNull();
  });
});

describe("describeOfferRefund", () => {
  it("says nothing when no refund is involved", () => {
    expect(describeOfferRefund(offer())).toBeNull();
  });

  it("explains a refund the team handles by hand", () => {
    expect(describeOfferRefund(offer({ refundStatus: "NEEDS_MANUAL_REFUND" }))).toContain(
      "by hand",
    );
  });
});
