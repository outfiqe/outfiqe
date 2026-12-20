import { OWNER_HANDOFF_STATUS } from "@outfiqe/utils";
import { describe, expect, it } from "vitest";

import { toOwnerHandoffBadgeLabel } from "./ownerHandoff.utils";

describe("toOwnerHandoffBadgeLabel", () => {
  it("shows when a live hand-off expires", () => {
    const label = toOwnerHandoffBadgeLabel({
      status: OWNER_HANDOFF_STATUS.AWAITING_OWNER,
      expiresAt: "2026-12-25T00:00:00.000Z",
      ownerName: "Ava",
    });

    expect(label).toMatch(/^Waiting for owner · expires /);
  });

  it("falls back to a plain label when the expiry is unknown", () => {
    expect(
      toOwnerHandoffBadgeLabel({
        status: OWNER_HANDOFF_STATUS.AWAITING_OWNER,
        expiresAt: null,
        ownerName: null,
      }),
    ).toBe("Waiting for owner");
  });

  it("labels an expired hand-off and a workspace never sent to its owner", () => {
    expect(
      toOwnerHandoffBadgeLabel({
        status: OWNER_HANDOFF_STATUS.HANDOFF_EXPIRED,
        expiresAt: null,
        ownerName: "Ava",
      }),
    ).toBe("Hand-off expired");
    expect(
      toOwnerHandoffBadgeLabel({
        status: OWNER_HANDOFF_STATUS.NO_OWNER_INVITED,
        expiresAt: null,
        ownerName: null,
      }),
    ).toBe("No owner yet");
  });
});
