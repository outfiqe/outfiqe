import { describe, expect, it } from "vitest";

import { createConcurrencySlots } from "./concurrency-slots.utils.js";

const LIMITS = { maxPerOwner: 2, maxTotal: 3 };

const claimGranted = (slots: ReturnType<typeof createConcurrencySlots>, ownerId: string) => {
  const slotClaim = slots.claim(ownerId);
  if (!slotClaim.isGranted) throw new Error(`Expected a slot for ${ownerId}`);
  return slotClaim;
};

describe("createConcurrencySlots", () => {
  it("refuses an owner who already holds their share", () => {
    const slots = createConcurrencySlots(LIMITS);
    claimGranted(slots, "first");
    claimGranted(slots, "first");

    expect(slots.claim("first")).toEqual({ isGranted: false, fullScope: "owner" });
    expect(slots.claim("second").isGranted).toBe(true);
  });

  it("refuses everyone once the total is taken", () => {
    const slots = createConcurrencySlots(LIMITS);
    claimGranted(slots, "first");
    claimGranted(slots, "second");
    claimGranted(slots, "third");

    expect(slots.claim("fourth")).toEqual({ isGranted: false, fullScope: "total" });
  });

  it("frees a slot once, however many times release runs", () => {
    const slots = createConcurrencySlots(LIMITS);
    const firstClaim = claimGranted(slots, "first");
    claimGranted(slots, "first");

    firstClaim.release();
    firstClaim.release();

    expect(slots.claim("first").isGranted).toBe(true);
    expect(slots.claim("first").isGranted).toBe(false);
  });
});
