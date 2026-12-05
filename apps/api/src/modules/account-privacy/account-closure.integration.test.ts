import request from "supertest";
import { describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  AccountClosureStatus,
  AccountStatus,
  BrandRole,
  UserRole,
} from "#generated/prisma/enums.js";
import { issueTokens } from "#modules/auth/auth.tokens.js";
import {
  CSRF_HEADER_NAME,
  csrfCookie,
  DEFAULT_TEST_PASSWORD,
  insertRefreshToken,
  TEST_CSRF_TOKEN,
} from "#test/integration/auth-fixtures.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import { createSignedInUser } from "#test/integration/policy-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const requestClosure = (authHeader: string) =>
  request(testApp)
    .post("/api/account/closure-request")
    .set("Authorization", authHeader)
    .send({ reason: "No longer needed" });

const completeClosure = (requestId: string, authHeader: string) =>
  request(testApp)
    .post(`/api/platform/account-closure-requests/${requestId}/complete`)
    .set("Authorization", authHeader)
    .send({ note: "Confirmed with the account holder" });

describe("account closure requests", () => {
  it("keeps one pending request that the account holder can cancel", async () => {
    const holder = await createSignedInUser();

    const first = await requestClosure(holder.authHeader);
    const repeated = await requestClosure(holder.authHeader);
    const cancelled = await request(testApp)
      .delete("/api/account/closure-request")
      .set("Authorization", holder.authHeader);
    const latest = await request(testApp)
      .get("/api/account/closure-request")
      .set("Authorization", holder.authHeader);

    expect(first.status).toBe(HTTP_STATUS.CREATED);
    expect(repeated.status).toBe(HTTP_STATUS.OK);
    expect(repeated.body.data.id).toBe(first.body.data.id);
    expect(cancelled.status).toBe(HTTP_STATUS.OK);
    expect(latest.body.data).toMatchObject({ status: AccountClosureStatus.CANCELLED });
    expect(await prisma.accountClosureRequest.count({ where: { userId: holder.userId } })).toBe(1);
  });

  it("closes the account on completion so it cannot sign in again, keeping its records", async () => {
    const admin = await createAdminSession();
    const holder = await createSignedInUser();
    const refreshToken = await insertRefreshToken(holder.userId);
    const { body } = await requestClosure(holder.authHeader);

    const queue = await request(testApp)
      .get("/api/platform/account-closure-requests?status=PENDING")
      .set("Authorization", admin.authHeader);
    const completed = await completeClosure(body.data.id, admin.authHeader);
    const repeated = await completeClosure(body.data.id, admin.authHeader);

    expect(queue.body.data.requests).toMatchObject([{ user: { id: holder.userId } }]);
    expect(completed.status).toBe(HTTP_STATUS.OK);
    expect(repeated.status).toBe(HTTP_STATUS.CONFLICT);

    const closed = await prisma.user.findUniqueOrThrow({ where: { id: holder.userId } });
    expect(closed).toMatchObject({ accountStatus: AccountStatus.CLOSED, email: holder.email });
    expect(await prisma.refreshToken.count({ where: { userId: holder.userId } })).toBe(0);

    const login = await request(testApp)
      .post("/api/auth/login")
      .send({ email: holder.email, password: DEFAULT_TEST_PASSWORD });
    const refresh = await request(testApp)
      .post("/api/auth/refresh")
      .set("Cookie", [`refresh_token=${refreshToken}`, csrfCookie()])
      .set(CSRF_HEADER_NAME, TEST_CSRF_TOKEN);

    expect(login.body.code).toBe("ACCOUNT_CLOSED");
    expect(refresh.status).toBe(HTTP_STATUS.UNAUTHORIZED);
    await expect(issueTokens(closed)).rejects.toMatchObject({ code: "ACCOUNT_CLOSED" });

    const audit = await prisma.platformAuditLog.findFirst({
      where: { targetId: body.data.id, actorUserId: admin.userId },
    });
    expect(audit).not.toBeNull();
  });

  it("does not close a platform team account", async () => {
    const admin = await createAdminSession();
    const teammate = await createSignedInUser(UserRole.ADMIN);
    const { body } = await requestClosure(teammate.authHeader);

    const response = await completeClosure(body.data.id, admin.authHeader);

    expect(response.body.code).toBe("CANNOT_CLOSE_ADMIN");
  });

  it("lets the platform cancel a pending request", async () => {
    const admin = await createAdminSession();
    const holder = await createSignedInUser();
    const { body } = await requestClosure(holder.authHeader);

    const response = await request(testApp)
      .post(`/api/platform/account-closure-requests/${body.data.id}/cancel`)
      .set("Authorization", admin.authHeader)
      .send({});

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(
      await prisma.accountClosureRequest.findUniqueOrThrow({ where: { id: body.data.id } }),
    ).toMatchObject({ status: AccountClosureStatus.CANCELLED, resolvedById: admin.userId });
  });

  it("refuses to close the owner of a shop that is still open", async () => {
    const admin = await createAdminSession();
    const owner = await createSignedInUser();
    const brand = await prisma.brand.create({
      data: {
        name: "Open Shop",
        contactName: "Owner",
        email: "open-shop@example.com",
        phone: "9800000000",
        instagram: "openshop",
      },
    });
    await prisma.brandMembership.create({
      data: { userId: owner.userId, brandId: brand.id, role: BrandRole.OWNER },
    });
    const { body } = await requestClosure(owner.authHeader);

    const completion = await completeClosure(body.data.id, admin.authHeader);

    expect(completion.status).toBe(HTTP_STATUS.CONFLICT);
    expect(
      await prisma.user.findUnique({
        where: { id: owner.userId },
        select: { accountStatus: true },
      }),
    ).toEqual({ accountStatus: AccountStatus.ACTIVE });
  });
});
