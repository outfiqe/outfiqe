import { randomUUID } from "node:crypto";

import { addDays } from "date-fns/addDays";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import { UserRole } from "#generated/prisma/enums.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { redis } from "#redis/redis.client.js";
import { createRoleLimitedStaffSession } from "#test/integration/auth-helpers.js";
import {
  authHeaderFor,
  createContentModerator,
  createPlainUser,
} from "#test/integration/creator-look-fixtures.js";
import { UNRELATED_PLATFORM_PERMISSION_KEY } from "#test/integration/crm-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const RESTRICTION_DAYS = 14;

const clearRestriction = (authHeader: string, userId: string) =>
  request(testApp)
    .post(`/api/platform/users/${userId}/clear-posting-restriction`)
    .set("Authorization", authHeader)
    .send();

const createRestrictedMember = async () => {
  const member = await createPlainUser("Restricted Member", "restricted-target");
  await prisma.user.update({
    where: { id: member.id },
    data: { postingRestrictedUntil: addDays(new Date(), RESTRICTION_DAYS) },
  });
  return member;
};

beforeEach(async () => {
  await redis.flushdb();
});

describe("POST /api/platform/users/:userId/clear-posting-restriction", () => {
  it("clears an active restriction and writes an audit entry", async () => {
    const moderator = await createContentModerator("Clearing Moderator", "clearing-moderator");
    const member = await createRestrictedMember();

    const response = await clearRestriction(authHeaderFor(moderator.id, UserRole.ADMIN), member.id);

    expect(response.status).toBe(200);
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: member.id } });
    expect(stored.postingRestrictedUntil).toBeNull();
    const auditEntry = await prisma.platformAuditLog.findFirst({
      where: {
        action: PLATFORM_AUDIT_ACTION.USER_POSTING_RESTRICTION_CLEARED,
        targetId: member.id,
      },
    });
    expect(auditEntry).toMatchObject({ actorUserId: moderator.id });
  });

  it("409s when the account is not restricted", async () => {
    const moderator = await createContentModerator("Idle Moderator", "idle-moderator");
    const member = await createPlainUser("Unrestricted", "unrestricted-target");

    const response = await clearRestriction(authHeaderFor(moderator.id, UserRole.ADMIN), member.id);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("NOT_POSTING_RESTRICTED");
  });

  it("404s an unknown user", async () => {
    const moderator = await createContentModerator("Lost Moderator", "lost-moderator");

    const response = await clearRestriction(
      authHeaderFor(moderator.id, UserRole.ADMIN),
      randomUUID(),
    );

    expect(response.status).toBe(404);
  });

  it("403s staff without the suspensions permission and leaves the restriction in place", async () => {
    const { authHeader } = await createRoleLimitedStaffSession(UNRELATED_PLATFORM_PERMISSION_KEY);
    const member = await createRestrictedMember();

    const response = await clearRestriction(authHeader, member.id);

    expect(response.status).toBe(403);
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: member.id } });
    expect(stored.postingRestrictedUntil).not.toBeNull();
  });

  it("rejects a shopper account and an unauthenticated caller", async () => {
    const member = await createRestrictedMember();
    const shopper = await createPlainUser("Nosy Shopper", "nosy-shopper");

    const asShopper = await clearRestriction(
      authHeaderFor(shopper.id, UserRole.CUSTOMER),
      member.id,
    );
    const anonymous = await request(testApp)
      .post(`/api/platform/users/${member.id}/clear-posting-restriction`)
      .send();

    expect(asShopper.status).toBe(403);
    expect(anonymous.status).toBe(401);
  });
});
