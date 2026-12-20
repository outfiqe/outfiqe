import { describe, expect, it } from "vitest";

import { MUSE_INVITE_STATUS } from "./muse-invite.constants.js";
import { resolveMuseInviteStatus } from "./muse-invite.utils.js";

const NOW = new Date("2026-12-19T00:00:00.000Z");
const FUTURE = new Date("2026-12-20T00:00:00.000Z");
const PAST = new Date("2026-12-18T00:00:00.000Z");

describe("resolveMuseInviteStatus", () => {
  it("is active until it expires", () => {
    expect(resolveMuseInviteStatus({ usedAt: null, revokedAt: null, expiresAt: FUTURE }, NOW)).toBe(
      MUSE_INVITE_STATUS.ACTIVE,
    );
    expect(resolveMuseInviteStatus({ usedAt: null, revokedAt: null, expiresAt: NOW }, NOW)).toBe(
      MUSE_INVITE_STATUS.EXPIRED,
    );
  });

  it("is used once the member applied, even after the expiry date", () => {
    expect(resolveMuseInviteStatus({ usedAt: PAST, revokedAt: null, expiresAt: PAST }, NOW)).toBe(
      MUSE_INVITE_STATUS.USED,
    );
  });

  it("is revoked when staff withdrew it", () => {
    expect(resolveMuseInviteStatus({ usedAt: null, revokedAt: PAST, expiresAt: FUTURE }, NOW)).toBe(
      MUSE_INVITE_STATUS.REVOKED,
    );
  });
});
