import { randomUUID } from "node:crypto";

import request from "supertest";
import { describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import { PolicyAcceptanceSource, PolicyDocumentType, UserRole } from "#generated/prisma/enums.js";
import {
  createUser,
  createUserHoldingHandle,
  CSRF_HEADER_NAME,
  csrfCookie,
  DEFAULT_TEST_PASSWORD,
  extractCookieValue,
  registerBody,
  TEST_CSRF_TOKEN,
} from "#test/integration/auth-fixtures.js";
import { publishPolicyVersion, publishUserAgreements } from "#test/integration/policy-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const publishShopperAgreements = async (): Promise<string[]> => {
  const userAgreementVersionIds = await publishUserAgreements();
  const guidelines = await publishPolicyVersion(PolicyDocumentType.COMMUNITY_GUIDELINES);
  return [...userAgreementVersionIds, guidelines.id];
};

const signIn = async (email: string, password = DEFAULT_TEST_PASSWORD) => {
  const response = await request(testApp).post("/api/auth/login").send({ email, password });
  expect(response.status).toBe(200);
  const accessToken: string = response.body.data.accessToken;
  return { accessToken, authHeader: `Bearer ${accessToken}` };
};

const signInGatedCustomer = async () => {
  const { user, password } = await createUser();
  return { user, ...(await signIn(user.email, password)) };
};

const GATED_REQUESTS = [
  { label: "an authenticated read", method: "get", path: "/api/wishlist" },
  { label: "a cart read", method: "get", path: "/api/cart" },
  { label: "a like", method: "post", path: `/api/creator-looks/${randomUUID()}/like` },
  { label: "a follow", method: "post", path: `/api/follows/USER/${randomUUID()}` },
  { label: "a post", method: "post", path: "/api/creator-looks" },
  { label: "a profile edit", method: "patch", path: "/api/users/me" },
  { label: "a password change", method: "post", path: "/api/auth/change-password" },
] as const;

describe("account setup gate", () => {
  it("flags a customer who never accepted the terms on login and on /me", async () => {
    await publishShopperAgreements();
    const { user, authHeader } = await signInGatedCustomer();

    const me = await request(testApp).get("/api/auth/me").set("Authorization", authHeader);

    expect(me.status).toBe(200);
    expect(me.body.data.id).toBe(user.id);
    expect(me.body.data.accountSetupRequired).toBe(true);
  });

  it.each(GATED_REQUESTS)("refuses $label while setup is required", async (gatedRequest) => {
    await publishShopperAgreements();
    const { authHeader } = await signInGatedCustomer();

    const response = await request(testApp)
      [gatedRequest.method](gatedRequest.path)
      .set("Authorization", authHeader)
      .send({});

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("ACCOUNT_SETUP_REQUIRED");
  });

  it("keeps the allow-listed routes working", async () => {
    await publishShopperAgreements();
    const { authHeader } = await signInGatedCustomer();

    const allowedResponses = await Promise.all([
      request(testApp).get("/api/policies/me/status").set("Authorization", authHeader),
      request(testApp).get("/api/policies/me/acceptances").set("Authorization", authHeader),
      request(testApp)
        .get("/api/users/handle-availability")
        .query({ handle: "free_handle_1" })
        .set("Authorization", authHeader),
      request(testApp).get("/api/account/closure-options").set("Authorization", authHeader),
    ]);

    expect(allowedResponses.map(({ status }) => status)).toEqual([200, 200, 200, 200]);
  });

  it("treats a gated token as a guest on optional-auth reads", async () => {
    await publishShopperAgreements();
    const { authHeader } = await signInGatedCustomer();

    const response = await request(testApp)
      .get("/api/creator-looks")
      .set("Authorization", authHeader);

    expect(response.status).toBe(200);
  });

  it("never gates a customer who registered with the agreements", async () => {
    const acceptedPolicyVersionIds = await publishShopperAgreements();
    const body = registerBody();
    await request(testApp)
      .post("/api/auth/register")
      .send({ ...body, acceptedPolicyVersionIds })
      .expect(201);
    await prisma.user.update({ where: { email: body.email }, data: { emailVerified: true } });

    const { authHeader } = await signIn(body.email, body.password);
    const wishlist = await request(testApp).get("/api/wishlist").set("Authorization", authHeader);
    const me = await request(testApp).get("/api/auth/me").set("Authorization", authHeader);

    expect(wishlist.status).toBe(200);
    expect(me.body.data.accountSetupRequired).toBe(false);
  });

  it.each([UserRole.BRAND_OWNER, UserRole.RIDER, UserRole.TENANT_STAFF, UserRole.ADMIN])(
    "never gates a %s account",
    async (role) => {
      await publishShopperAgreements();
      const { user, password } = await createUser();
      await prisma.user.update({ where: { id: user.id }, data: { role } });

      const { authHeader } = await signIn(user.email, password);
      const me = await request(testApp).get("/api/auth/me").set("Authorization", authHeader);

      expect(me.body.data.accountSetupRequired).toBe(false);
    },
  );

  it("does not gate anyone while no terms are published", async () => {
    const { authHeader } = await signInGatedCustomer();

    const response = await request(testApp).get("/api/wishlist").set("Authorization", authHeader);

    expect(response.status).toBe(200);
  });
});

describe("POST /api/auth/account-setup", () => {
  it("records the acceptances, saves the profile and clears the gate", async () => {
    const acceptedPolicyVersionIds = await publishShopperAgreements();
    const { user, authHeader } = await signInGatedCustomer();

    const response = await request(testApp)
      .post("/api/auth/account-setup")
      .set("Authorization", authHeader)
      .send({ name: "  Sita Rai ", handle: "sita_rai", acceptedPolicyVersionIds });

    expect(response.status).toBe(200);
    expect(response.body.data.user).toMatchObject({
      name: "Sita Rai",
      handle: "sita_rai",
      accountSetupRequired: false,
    });
    const newAuthHeader = `Bearer ${response.body.data.accessToken}`;
    await request(testApp).get("/api/wishlist").set("Authorization", newAuthHeader).expect(200);

    const acceptances = await prisma.policyAcceptance.findMany({ where: { userId: user.id } });
    expect(acceptances).toHaveLength(acceptedPolicyVersionIds.length);
    expect(
      acceptances.every(({ source }) => source === PolicyAcceptanceSource.SOCIAL_SIGN_IN),
    ).toBe(true);
  });

  it("carries no gate claim on the next refresh", async () => {
    const acceptedPolicyVersionIds = await publishShopperAgreements();
    const { user, password } = await createUser();
    const login = await request(testApp)
      .post("/api/auth/login")
      .send({ email: user.email, password });
    const refreshCookie = extractCookieValue(login, "refresh_token");
    await request(testApp)
      .post("/api/auth/account-setup")
      .set("Authorization", `Bearer ${login.body.data.accessToken}`)
      .send({ name: "Sita Rai", handle: "sita_rai_2", acceptedPolicyVersionIds })
      .expect(200);

    const refreshed = await request(testApp)
      .post("/api/auth/refresh")
      .set("Cookie", [`refresh_token=${refreshCookie}`, csrfCookie()])
      .set(CSRF_HEADER_NAME, TEST_CSRF_TOKEN);

    expect(refreshed.status).toBe(200);
    await request(testApp)
      .get("/api/wishlist")
      .set("Authorization", `Bearer ${refreshed.body.data.accessToken}`)
      .expect(200);
  });

  it("refuses without the community guidelines and changes nothing", async () => {
    const [termsVersionId, privacyVersionId] = await publishShopperAgreements();
    const { user, authHeader } = await signInGatedCustomer();

    const response = await request(testApp)
      .post("/api/auth/account-setup")
      .set("Authorization", authHeader)
      .send({
        name: "Sita Rai",
        handle: "sita_rai_3",
        acceptedPolicyVersionIds: [termsVersionId, privacyVersionId],
      });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("AGREEMENT_REQUIRED");
    expect(await prisma.policyAcceptance.count({ where: { userId: user.id } })).toBe(0);
    const unchanged = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(unchanged.handle).toBe(user.handle);
  });

  it("refuses a handle another account holds and records nothing", async () => {
    const acceptedPolicyVersionIds = await publishShopperAgreements();
    await createUserHoldingHandle("taken_handle");
    const { user, authHeader } = await signInGatedCustomer();

    const response = await request(testApp)
      .post("/api/auth/account-setup")
      .set("Authorization", authHeader)
      .send({ name: "Sita Rai", handle: "taken_handle", acceptedPolicyVersionIds });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("HANDLE_TAKEN");
    expect(await prisma.policyAcceptance.count({ where: { userId: user.id } })).toBe(0);
  });

  it("answers 409 when setup is already complete", async () => {
    const acceptedPolicyVersionIds = await publishShopperAgreements();
    const { authHeader } = await signInGatedCustomer();
    const setupBody = { name: "Sita Rai", handle: "sita_rai_4", acceptedPolicyVersionIds };
    await request(testApp)
      .post("/api/auth/account-setup")
      .set("Authorization", authHeader)
      .send(setupBody)
      .expect(200);

    const repeated = await request(testApp)
      .post("/api/auth/account-setup")
      .set("Authorization", authHeader)
      .send({ ...setupBody, handle: "sita_rai_5" });

    expect(repeated.status).toBe(409);
    expect(repeated.body.code).toBe("ACCOUNT_SETUP_ALREADY_COMPLETE");
  });

  it("validates the body", async () => {
    await publishShopperAgreements();
    const { authHeader } = await signInGatedCustomer();

    const response = await request(testApp)
      .post("/api/auth/account-setup")
      .set("Authorization", authHeader)
      .send({ name: "", handle: "x", acceptedPolicyVersionIds: [] });

    expect(response.status).toBe(422);
  });

  it("requires authentication", async () => {
    await request(testApp).post("/api/auth/account-setup").send({}).expect(401);
  });
});
