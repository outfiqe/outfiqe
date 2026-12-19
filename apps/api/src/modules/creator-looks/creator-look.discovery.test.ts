import { describe, expect, it } from "vitest";

import { LookDiscoveryStatus } from "#generated/prisma/enums.js";

import {
  DISCOVERABLE_LOOK_WHERE,
  discoverableLookSql,
  FOLLOWER_VISIBLE_LOOK_WHERE,
  visibleToViewerLookWhere,
} from "./creator-look.discovery.js";

describe("DISCOVERABLE_LOOK_WHERE", () => {
  it("admits only eligible looks", () => {
    expect(DISCOVERABLE_LOOK_WHERE).toEqual({ discoveryStatus: LookDiscoveryStatus.ELIGIBLE });
  });
});

describe("FOLLOWER_VISIBLE_LOOK_WHERE", () => {
  it("admits eligible and new-account-held looks but not review-held or suppressed ones", () => {
    expect(FOLLOWER_VISIBLE_LOOK_WHERE).toEqual({
      discoveryStatus: {
        in: [LookDiscoveryStatus.ELIGIBLE, LookDiscoveryStatus.HELD_NEW_ACCOUNT],
      },
    });
  });
});

describe("visibleToViewerLookWhere", () => {
  it("shows an anonymous viewer only follower-visible looks", () => {
    expect(visibleToViewerLookWhere(undefined)).toEqual(FOLLOWER_VISIBLE_LOOK_WHERE);
  });

  it("also shows a signed-in viewer their own looks whatever their status", () => {
    expect(visibleToViewerLookWhere("viewer-1")).toEqual({
      OR: [{ creatorId: "viewer-1" }, FOLLOWER_VISIBLE_LOOK_WHERE],
    });
  });
});

describe("discoverableLookSql", () => {
  it("compares the aliased discovery status column to the eligible value", () => {
    expect(discoverableLookSql("cl").sql).toBe("cl.discovery_status = 'ELIGIBLE'");
  });
});
