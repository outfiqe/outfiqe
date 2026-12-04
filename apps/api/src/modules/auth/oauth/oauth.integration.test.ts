import { randomUUID } from "node:crypto";

import { millisecondsInSecond } from "date-fns/constants";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";

import { env } from "#config/env.config.js";
import { prisma } from "#db/prisma.js";
import { OAuthProvider } from "#generated/prisma/enums.js";
import { hashPassword } from "#lib/password.utils.js";
import { redis } from "#redis/redis.client.js";
import { redisKeys } from "#redis/redis.keys.js";
import { CSRF_HEADER_NAME, csrfCookie, TEST_CSRF_TOKEN } from "#test/integration/auth-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import { uniquePhone } from "#test/integration/unique-values.js";

import {
  OAUTH_START_IP_RATE_LIMIT_MAX_REQUESTS,
  OAUTH_STATE_TTL_MS,
  OAUTH_UNLINK_RATE_LIMIT_MAX_REQUESTS,
} from "./oauth.constants.js";

const googleExchangeMock = vi.hoisted(() => vi.fn());
const facebookExchangeMock = vi.hoisted(() => vi.fn());

vi.mock("./providers/google.provider.js", () => ({
  exchangeGoogleAuthorizationCode: googleExchangeMock,
}));
vi.mock("./providers/facebook.provider.js", () => ({
  exchangeFacebookAuthorizationCode: facebookExchangeMock,
}));

afterEach(() => {
  vi.clearAllMocks();
});

const uniqueEmail = () => `oauth-${randomUUID()}@outfiqe.test`;

const mockGoogleProfile = (
  overrides: Partial<{
    providerUserId: string;
    email: string;
    emailVerified: boolean;
    name: string;
    avatarUrl: string | null;
  }> = {},
) => ({
  providerUserId: `google-${randomUUID()}`,
  email: uniqueEmail(),
  emailVerified: true,
  name: "OAuth Test User",
  avatarUrl: null,
  ...overrides,
});

const findSetCookie = (response: request.Response, cookieName: string): string | undefined => {
  const rawCookies = response.headers["set-cookie"];
  const cookies = Array.isArray(rawCookies) ? rawCookies : rawCookies ? [rawCookies] : [];
  return cookies.find((cookie) => cookie.startsWith(`${cookieName}=`));
};

const extractCookieValue = (response: request.Response, cookieName: string): string | undefined => {
  const match = findSetCookie(response, cookieName);
  if (!match) return undefined;

  return match.slice(cookieName.length + 1).split(";")[0];
};

const expectNoSessionCookies = (response: request.Response): void => {
  expect(extractCookieValue(response, "refresh_token")).toBeUndefined();
  expect(extractCookieValue(response, "has_session")).toBeUndefined();
};

const redirectLocationOf = (response: request.Response): URL => {
  const location = response.headers.location as string | undefined;
  if (!location) throw new Error("Expected a Location header on the redirect response");
  return new URL(location);
};

type StartedFlow = { state: string; browserCookie: string };

const OAUTH_BROWSER_COOKIE_PREFIX = "oauth_flow_";

const readStartedFlow = (response: request.Response, authorizationUrl: string): StartedFlow => {
  const state = new URL(authorizationUrl).searchParams.get("state");
  if (!state) throw new Error(`No state param found in authorization url: ${authorizationUrl}`);

  const cookieName = `${OAUTH_BROWSER_COOKIE_PREFIX}${state}`;
  const browserSecret = extractCookieValue(response, cookieName);
  if (!browserSecret) throw new Error(`Expected the ${cookieName} cookie to be set`);

  return { state, browserCookie: `${cookieName}=${browserSecret}` };
};

const startGoogleFlow = async (redirectAfter?: string): Promise<StartedFlow> => {
  const response = await request(testApp)
    .get("/api/auth/oauth/google/start")
    .query(redirectAfter !== undefined ? { redirect: redirectAfter } : {});

  expect(response.status).toBe(302);
  return readStartedFlow(response, redirectLocationOf(response).toString());
};

const callCallback = (provider: string, { state, browserCookie }: StartedFlow) =>
  request(testApp)
    .get(`/api/auth/oauth/${provider}/callback`)
    .set("Cookie", [browserCookie])
    .query({ code: "test-code", state });

const callGoogleCallback = (flow: StartedFlow) => callCallback("google", flow);

const expectStateRejection = (response: request.Response): void => {
  expect(response.status).toBe(302);
  const location = redirectLocationOf(response);
  expect(location.pathname).toBe("/auth/oauth-callback");
  expect(location.searchParams.get("error")).toBe("OAUTH_STATE_INVALID");
  expectNoSessionCookies(response);
};

const createPasswordUser = async (password = "correct-horse-battery") => {
  const user = await prisma.user.create({
    data: {
      email: uniqueEmail(),
      name: "Password User",
      handle: `password-user-${randomUUID().slice(0, 8)}`,
      phone: uniquePhone(),
      passwordHash: await hashPassword(password),
      emailVerified: true,
    },
  });
  return { user, password };
};

const loginAndGetAccessToken = async (email: string, password: string): Promise<string> => {
  const response = await request(testApp).post("/api/auth/login").send({ email, password });
  return response.body.data.accessToken as string;
};

const bootstrapAccessTokenFromRefreshCookie = async (refreshToken: string): Promise<string> => {
  const response = await request(testApp)
    .post("/api/auth/session")
    .set("Cookie", [`refresh_token=${refreshToken}`, csrfCookie()])
    .set(CSRF_HEADER_NAME, TEST_CSRF_TOKEN);
  return response.body.data.accessToken as string;
};

const bearer = (accessToken: string): [string, string] => [
  "Authorization",
  `Bearer ${accessToken}`,
];

const requestLinkStart = (provider: string, accessToken: string) =>
  request(testApp)
    .post(`/api/auth/oauth/${provider}/link/start`)
    .set(...bearer(accessToken));

const startLinkFlow = async (provider: string, accessToken: string): Promise<StartedFlow> => {
  const response = await requestLinkStart(provider, accessToken);

  expect(response.status).toBe(200);
  return readStartedFlow(response, response.body.data.authorizationUrl as string);
};

describe("GET /api/auth/oauth/:provider/start", () => {
  it("redirects to Google's authorization endpoint with a PKCE challenge and state", async () => {
    const response = await request(testApp).get("/api/auth/oauth/google/start");

    expect(response.status).toBe(302);
    const location = redirectLocationOf(response);
    expect(location.origin + location.pathname).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth",
    );
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    expect(location.searchParams.get("code_challenge")).toBeTruthy();
    expect(location.searchParams.get("state")).toBeTruthy();
    expect(location.searchParams.get("scope")).toBe("openid email profile");
    expect(location.searchParams.get("prompt")).toBe("select_account");
  });

  it("rejects an unsupported provider", async () => {
    const response = await request(testApp).get("/api/auth/oauth/twitter/start");

    expect(response.status).toBe(422);
  });

  it("rate limits repeated start requests from the same ip", async () => {
    for (let attempt = 0; attempt < OAUTH_START_IP_RATE_LIMIT_MAX_REQUESTS; attempt += 1) {
      const response = await request(testApp).get("/api/auth/oauth/google/start");
      expect(response.status).toBe(302);
    }

    const limited = await request(testApp).get("/api/auth/oauth/google/start");

    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe("RATE_LIMITED");
  });
});

describe("GET /api/auth/oauth/:provider/callback", () => {
  it("signs in an existing linked identity through the same session-issuance path as password login", async () => {
    const password = "correct-horse-battery";
    const user = await prisma.user.create({
      data: {
        email: uniqueEmail(),
        name: "Linked OAuth User",
        handle: `linked-oauth-${randomUUID().slice(0, 8)}`,
        phone: uniquePhone(),
        passwordHash: await hashPassword(password),
        emailVerified: true,
      },
    });
    const profile = mockGoogleProfile({ email: user.email });
    await prisma.oAuthIdentity.create({
      data: {
        userId: user.id,
        provider: OAuthProvider.GOOGLE,
        providerUserId: profile.providerUserId,
        emailAtLinkTime: user.email,
      },
    });
    googleExchangeMock.mockResolvedValue(profile);

    const flow = await startGoogleFlow("/dashboard");
    const response = await callGoogleCallback(flow);

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(`${env.FRONTEND_URL}/dashboard`);
    expect(extractCookieValue(response, "refresh_token")).toBeTruthy();
    expect(extractCookieValue(response, "has_session")).toBe("1");
    expect(extractCookieValue(response, "csrf_token")).toBeTruthy();
    expect(response.headers.location).not.toContain("accessToken");
  });

  it("sets a short-lived httpOnly SameSite=Lax cookie that ties the flow to this browser", async () => {
    const response = await request(testApp).get("/api/auth/oauth/google/start");

    const state = redirectLocationOf(response).searchParams.get("state");
    const browserCookie = findSetCookie(response, `${OAUTH_BROWSER_COOKIE_PREFIX}${state}`);
    expect(browserCookie).toMatch(/HttpOnly/i);
    expect(browserCookie).toMatch(/SameSite=Lax/i);
    expect(browserCookie).toContain("Path=/api/auth/oauth;");
    expect(browserCookie).toContain(`Max-Age=${OAUTH_STATE_TTL_MS / millisecondsInSecond}`);
  });

  it("rejects a callback without the browser cookie and leaves the state usable", async () => {
    googleExchangeMock.mockResolvedValue(mockGoogleProfile());
    const flow = await startGoogleFlow();

    const response = await request(testApp)
      .get("/api/auth/oauth/google/callback")
      .query({ code: "test-code", state: flow.state });

    expectStateRejection(response);
    expect(googleExchangeMock).not.toHaveBeenCalled();
    expect(await redis.get(redisKeys.oauthState(flow.state))).toBeTruthy();
  });

  it("rejects a callback whose browser cookie belongs to a different flow", async () => {
    const flow = await startGoogleFlow();
    const otherFlow = await startGoogleFlow();
    const otherBrowserSecret = otherFlow.browserCookie.split("=").at(1);

    const response = await callGoogleCallback({
      state: flow.state,
      browserCookie: `${OAUTH_BROWSER_COOKIE_PREFIX}${flow.state}=${otherBrowserSecret}`,
    });

    expectStateRejection(response);
    expect(googleExchangeMock).not.toHaveBeenCalled();
    expect(await redis.get(redisKeys.oauthState(flow.state))).toBeTruthy();
  });

  it("completes two flows started side by side and clears each flow's cookie", async () => {
    googleExchangeMock.mockResolvedValue(mockGoogleProfile());
    const firstTabFlow = await startGoogleFlow("/dashboard");
    const secondTabFlow = await startGoogleFlow("/wishlist");

    const firstResponse = await callGoogleCallback(firstTabFlow);
    const secondResponse = await callGoogleCallback(secondTabFlow);

    expect(firstResponse.headers.location).toBe(`${env.FRONTEND_URL}/dashboard`);
    expect(secondResponse.headers.location).toBe(`${env.FRONTEND_URL}/wishlist`);
    expect(
      extractCookieValue(firstResponse, `${OAUTH_BROWSER_COOKIE_PREFIX}${firstTabFlow.state}`),
    ).toBe("");
  });

  it("issues the refresh cookie as SameSite=Lax so it survives the cross-site redirect back from the provider", async () => {
    const profile = mockGoogleProfile();
    googleExchangeMock.mockResolvedValue(profile);

    const flow = await startGoogleFlow("/dashboard");
    const response = await callGoogleCallback(flow);

    expect(response.status).toBe(302);
    expect(findSetCookie(response, "refresh_token")).toMatch(/SameSite=Lax/i);
  });

  it("auto-creates a new account and oauth identity when no user or identity matches", async () => {
    const profile = mockGoogleProfile();
    googleExchangeMock.mockResolvedValue(profile);

    const flow = await startGoogleFlow();
    const response = await callGoogleCallback(flow);

    expect(response.status).toBe(302);
    expect(extractCookieValue(response, "refresh_token")).toBeTruthy();

    const createdUser = await prisma.user.findUniqueOrThrow({ where: { email: profile.email } });
    expect(createdUser.passwordHash).toBeNull();
    expect(createdUser.emailVerified).toBe(true);

    const identity = await prisma.oAuthIdentity.findUniqueOrThrow({
      where: {
        provider_providerUserId: {
          provider: OAuthProvider.GOOGLE,
          providerUserId: profile.providerUserId,
        },
      },
    });
    expect(identity.userId).toBe(createdUser.id);
  });

  it("returns a link-required redirect instead of auto-signing-in when the email matches an existing password account", async () => {
    const password = "correct-horse-battery";
    const existingUser = await prisma.user.create({
      data: {
        email: uniqueEmail(),
        name: "Existing Password User",
        handle: `existing-pw-${randomUUID().slice(0, 8)}`,
        phone: uniquePhone(),
        passwordHash: await hashPassword(password),
        emailVerified: true,
      },
    });
    const profile = mockGoogleProfile({ email: existingUser.email });
    googleExchangeMock.mockResolvedValue(profile);

    const flow = await startGoogleFlow();
    const response = await callGoogleCallback(flow);

    expect(response.status).toBe(302);
    const location = redirectLocationOf(response);
    expect(location.pathname).toBe("/auth/oauth-callback");
    expect(location.searchParams.get("email")).toBe(existingUser.email);
    expect(location.searchParams.get("provider")).toBe("google");
    const linkToken = location.searchParams.get("linkToken");
    expect(linkToken).toBeTruthy();
    expectNoSessionCookies(response);

    const usersWithThisEmail = await prisma.user.count({ where: { email: existingUser.email } });
    expect(usersWithThisEmail).toBe(1);

    const pendingRecordRaw = await redis.get(redisKeys.oauthLinkPending(linkToken as string));
    expect(pendingRecordRaw).toBeTruthy();
    const pendingRecord = JSON.parse(pendingRecordRaw as string) as { userId: string };
    expect(pendingRecord.userId).toBe(existingUser.id);
  });

  it("rejects an unverified provider email without creating an account", async () => {
    const profile = mockGoogleProfile({ emailVerified: false });
    googleExchangeMock.mockResolvedValue(profile);

    const flow = await startGoogleFlow();
    const response = await callGoogleCallback(flow);

    expect(response.status).toBe(302);
    const location = redirectLocationOf(response);
    expect(location.pathname).toBe("/auth/oauth-callback");
    expect(location.searchParams.get("error")).toBeTruthy();
    expectNoSessionCookies(response);

    const createdUser = await prisma.user.findUnique({ where: { email: profile.email } });
    expect(createdUser).toBeNull();
  });

  it("rejects a callback with a missing or invalid state", async () => {
    const response = await callGoogleCallback({
      state: "never-issued-state",
      browserCookie: "unrelated=value",
    });

    expect(response.status).toBe(302);
    const location = redirectLocationOf(response);
    expect(location.pathname).toBe("/auth/oauth-callback");
    expect(location.searchParams.get("error")).toBeTruthy();
    expectNoSessionCookies(response);
    expect(googleExchangeMock).not.toHaveBeenCalled();
  });

  it("rejects a replayed (already consumed) state", async () => {
    const profile = mockGoogleProfile();
    googleExchangeMock.mockResolvedValue(profile);

    const flow = await startGoogleFlow();
    const firstResponse = await callGoogleCallback(flow);
    expect(extractCookieValue(firstResponse, "refresh_token")).toBeTruthy();

    const replayedResponse = await callGoogleCallback(flow);

    expect(replayedResponse.status).toBe(302);
    const location = redirectLocationOf(replayedResponse);
    expect(location.searchParams.get("error")).toBeTruthy();
    expectNoSessionCookies(replayedResponse);
    expect(googleExchangeMock).toHaveBeenCalledTimes(1);
  });

  it("rejects a callback whose provider does not match the state's stored provider", async () => {
    const flow = await startGoogleFlow();

    const response = await callCallback("facebook", flow);

    expect(response.status).toBe(302);
    const location = redirectLocationOf(response);
    expect(location.searchParams.get("error")).toBeTruthy();
    expectNoSessionCookies(response);
    expect(facebookExchangeMock).not.toHaveBeenCalled();
  });

  it("redirects with an error when the provider reports an oauth error or omits code/state", async () => {
    const response = await request(testApp)
      .get("/api/auth/oauth/google/callback")
      .query({ error: "access_denied" });

    expect(response.status).toBe(302);
    const location = redirectLocationOf(response);
    expect(location.pathname).toBe("/auth/oauth-callback");
    expect(location.searchParams.get("error")).toBeTruthy();
    expectNoSessionCookies(response);
    expect(googleExchangeMock).not.toHaveBeenCalled();
  });

  it("sanitizes an unsafe absolute redirect target back to the site root", async () => {
    const profile = mockGoogleProfile();
    googleExchangeMock.mockResolvedValue(profile);

    const flow = await startGoogleFlow("https://evil.example/steal");
    const response = await callGoogleCallback(flow);

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(`${env.FRONTEND_URL}/`);
  });
});

describe("POST /api/auth/oauth/:provider/link/start", () => {
  it("requires authentication", async () => {
    const response = await request(testApp).post("/api/auth/oauth/google/link/start");

    expect(response.status).toBe(401);
  });

  it("returns the provider's authorization url and ties the flow to this browser", async () => {
    const { user, password } = await createPasswordUser();
    const accessToken = await loginAndGetAccessToken(user.email, password);

    const response = await requestLinkStart("google", accessToken);

    expect(response.status).toBe(200);
    const authorizationUrl = new URL(response.body.data.authorizationUrl as string);
    expect(authorizationUrl.origin + authorizationUrl.pathname).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth",
    );
    expect(authorizationUrl.searchParams.get("prompt")).toBe("select_account");
    expect(readStartedFlow(response, authorizationUrl.toString()).state).toBeTruthy();
  });
});

describe("GET /api/auth/oauth/:provider/callback (link intent)", () => {
  it("connects a new provider to the already-authenticated user and redirects to security settings", async () => {
    const { user, password } = await createPasswordUser();
    const accessToken = await loginAndGetAccessToken(user.email, password);
    const profile = mockGoogleProfile();
    googleExchangeMock.mockResolvedValue(profile);

    const flow = await startLinkFlow("google", accessToken);
    const response = await callGoogleCallback(flow);

    expect(response.status).toBe(302);
    const location = redirectLocationOf(response);
    expect(location.pathname).toBe("/settings/security");
    expect(location.searchParams.get("linked")).toBe("google");
    expectNoSessionCookies(response);

    const identity = await prisma.oAuthIdentity.findUniqueOrThrow({
      where: {
        provider_providerUserId: {
          provider: OAuthProvider.GOOGLE,
          providerUserId: profile.providerUserId,
        },
      },
    });
    expect(identity.userId).toBe(user.id);
    expect(identity.revokedAt).toBeNull();
  });

  it("does not connect the provider when the callback arrives without the browser cookie", async () => {
    const { user, password } = await createPasswordUser();
    const accessToken = await loginAndGetAccessToken(user.email, password);
    googleExchangeMock.mockResolvedValue(mockGoogleProfile());
    const flow = await startLinkFlow("google", accessToken);

    const response = await request(testApp)
      .get("/api/auth/oauth/google/callback")
      .query({ code: "test-code", state: flow.state });

    expectStateRejection(response);
    expect(await prisma.oAuthIdentity.count({ where: { userId: user.id } })).toBe(0);
  });

  it("rejects connecting a provider identity that's already linked to a different account", async () => {
    const otherOwner = await createPasswordUser();
    const profile = mockGoogleProfile();
    await prisma.oAuthIdentity.create({
      data: {
        userId: otherOwner.user.id,
        provider: OAuthProvider.GOOGLE,
        providerUserId: profile.providerUserId,
        emailAtLinkTime: otherOwner.user.email,
      },
    });

    const { user, password } = await createPasswordUser();
    const accessToken = await loginAndGetAccessToken(user.email, password);
    googleExchangeMock.mockResolvedValue(profile);

    const flow = await startLinkFlow("google", accessToken);
    const response = await callGoogleCallback(flow);

    expect(response.status).toBe(302);
    const location = redirectLocationOf(response);
    expect(location.searchParams.get("error")).toBeTruthy();

    const identity = await prisma.oAuthIdentity.findUniqueOrThrow({
      where: {
        provider_providerUserId: {
          provider: OAuthProvider.GOOGLE,
          providerUserId: profile.providerUserId,
        },
      },
    });
    expect(identity.userId).toBe(otherOwner.user.id);
  });
});

describe("POST /api/auth/oauth/:provider/link/confirm", () => {
  it("links the identity and signs the user in when the password is correct", async () => {
    const { user, password } = await createPasswordUser();
    const profile = mockGoogleProfile({ email: user.email });
    googleExchangeMock.mockResolvedValue(profile);

    const flow = await startGoogleFlow();
    const collisionResponse = await callGoogleCallback(flow);
    const linkToken = redirectLocationOf(collisionResponse).searchParams.get("linkToken");
    if (!linkToken) throw new Error("Expected a linkToken from the collision redirect");

    const response = await request(testApp)
      .post("/api/auth/oauth/google/link/confirm")
      .send({ linkToken, password });

    expect(response.status).toBe(200);
    expect(response.body.data.accessToken).toBeTruthy();
    expect(extractCookieValue(response, "refresh_token")).toBeTruthy();

    const identity = await prisma.oAuthIdentity.findUniqueOrThrow({
      where: {
        provider_providerUserId: {
          provider: OAuthProvider.GOOGLE,
          providerUserId: profile.providerUserId,
        },
      },
    });
    expect(identity.userId).toBe(user.id);

    const pendingRecordRaw = await redis.get(redisKeys.oauthLinkPending(linkToken));
    expect(pendingRecordRaw).toBeNull();
  });

  it("rejects an incorrect password without consuming the link token", async () => {
    const { user, password } = await createPasswordUser();
    const profile = mockGoogleProfile({ email: user.email });
    googleExchangeMock.mockResolvedValue(profile);

    const flow = await startGoogleFlow();
    const collisionResponse = await callGoogleCallback(flow);
    const linkToken = redirectLocationOf(collisionResponse).searchParams.get("linkToken");
    if (!linkToken) throw new Error("Expected a linkToken from the collision redirect");

    const wrongAttempt = await request(testApp)
      .post("/api/auth/oauth/google/link/confirm")
      .send({ linkToken, password: "not-the-right-password" });
    expect(wrongAttempt.status).toBe(401);

    const retryWithCorrectPassword = await request(testApp)
      .post("/api/auth/oauth/google/link/confirm")
      .send({ linkToken, password });
    expect(retryWithCorrectPassword.status).toBe(200);
  });

  it("rejects an unknown or expired link token", async () => {
    const response = await request(testApp)
      .post("/api/auth/oauth/google/link/confirm")
      .send({ linkToken: "never-issued-link-token", password: "whatever123" });

    expect(response.status).toBe(400);
  });
});

describe("DELETE /api/auth/oauth/:provider/link", () => {
  it("requires authentication", async () => {
    const response = await request(testApp).delete("/api/auth/oauth/google/link").send({});

    expect(response.status).toBe(401);
  });

  it("unlinks a connected provider when the password is correct", async () => {
    const { user, password } = await createPasswordUser();
    await prisma.oAuthIdentity.create({
      data: {
        userId: user.id,
        provider: OAuthProvider.GOOGLE,
        providerUserId: `google-${randomUUID()}`,
        emailAtLinkTime: user.email,
      },
    });
    const accessToken = await loginAndGetAccessToken(user.email, password);

    const response = await request(testApp)
      .delete("/api/auth/oauth/google/link")
      .set(...bearer(accessToken))
      .send({ password });

    expect(response.status).toBe(200);
    const identity = await prisma.oAuthIdentity.findFirstOrThrow({ where: { userId: user.id } });
    expect(identity.revokedAt).not.toBeNull();
  });

  it("rejects an incorrect password and leaves the identity connected", async () => {
    const { user, password } = await createPasswordUser();
    await prisma.oAuthIdentity.create({
      data: {
        userId: user.id,
        provider: OAuthProvider.GOOGLE,
        providerUserId: `google-${randomUUID()}`,
        emailAtLinkTime: user.email,
      },
    });
    const accessToken = await loginAndGetAccessToken(user.email, password);

    const response = await request(testApp)
      .delete("/api/auth/oauth/google/link")
      .set(...bearer(accessToken))
      .send({ password: "not-the-right-password" });

    expect(response.status).toBe(401);
    const identity = await prisma.oAuthIdentity.findFirstOrThrow({ where: { userId: user.id } });
    expect(identity.revokedAt).toBeNull();
  });

  it("blocks unlinking the sole auth method for a password-less oauth-only account", async () => {
    const profile = mockGoogleProfile();
    googleExchangeMock.mockResolvedValue(profile);
    const flow = await startGoogleFlow();
    const signInResponse = await callGoogleCallback(flow);
    const refreshToken = extractCookieValue(signInResponse, "refresh_token");
    if (!refreshToken) throw new Error("Expected the auto-created user to be signed in");
    const accessToken = await bootstrapAccessTokenFromRefreshCookie(refreshToken);

    const response = await request(testApp)
      .delete("/api/auth/oauth/google/link")
      .set(...bearer(accessToken))
      .send({});

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("ONLY_AUTH_METHOD");
  });

  it("allows unlinking a password-less account's provider once a second provider is connected", async () => {
    const profile = mockGoogleProfile();
    googleExchangeMock.mockResolvedValue(profile);
    const flow = await startGoogleFlow();
    const signInResponse = await callGoogleCallback(flow);
    const refreshToken = extractCookieValue(signInResponse, "refresh_token");
    if (!refreshToken) throw new Error("Expected the auto-created user to be signed in");
    const accessToken = await bootstrapAccessTokenFromRefreshCookie(refreshToken);

    const facebookProfile = { ...mockGoogleProfile(), providerUserId: `facebook-${randomUUID()}` };
    facebookExchangeMock.mockResolvedValue(facebookProfile);
    const linkFlow = await startLinkFlow("facebook", accessToken);
    await callCallback("facebook", linkFlow);

    const response = await request(testApp)
      .delete("/api/auth/oauth/google/link")
      .set(...bearer(accessToken))
      .send({});

    expect(response.status).toBe(200);
  });

  it("rate limits repeated incorrect password attempts against the same account", async () => {
    const { user, password } = await createPasswordUser();
    await prisma.oAuthIdentity.create({
      data: {
        userId: user.id,
        provider: OAuthProvider.GOOGLE,
        providerUserId: `google-${randomUUID()}`,
        emailAtLinkTime: user.email,
      },
    });
    const accessToken = await loginAndGetAccessToken(user.email, password);

    for (let attempt = 0; attempt < OAUTH_UNLINK_RATE_LIMIT_MAX_REQUESTS; attempt += 1) {
      const response = await request(testApp)
        .delete("/api/auth/oauth/google/link")
        .set(...bearer(accessToken))
        .send({ password: "not-the-right-password" });
      expect(response.status).toBe(401);
    }

    const limited = await request(testApp)
      .delete("/api/auth/oauth/google/link")
      .set(...bearer(accessToken))
      .send({ password: "not-the-right-password" });

    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe("RATE_LIMITED");
  });
});

describe("GET /api/auth/oauth/linked", () => {
  it("requires authentication", async () => {
    const response = await request(testApp).get("/api/auth/oauth/linked");

    expect(response.status).toBe(401);
  });

  it("lists the caller's active linked providers", async () => {
    const { user, password } = await createPasswordUser();
    await prisma.oAuthIdentity.create({
      data: {
        userId: user.id,
        provider: OAuthProvider.GOOGLE,
        providerUserId: `google-${randomUUID()}`,
        emailAtLinkTime: user.email,
      },
    });
    const revokedIdentity = await prisma.oAuthIdentity.create({
      data: {
        userId: user.id,
        provider: OAuthProvider.FACEBOOK,
        providerUserId: `facebook-${randomUUID()}`,
        emailAtLinkTime: user.email,
      },
    });
    await prisma.oAuthIdentity.update({
      where: { id: revokedIdentity.id },
      data: { revokedAt: new Date() },
    });
    const accessToken = await loginAndGetAccessToken(user.email, password);

    const response = await request(testApp)
      .get("/api/auth/oauth/linked")
      .set(...bearer(accessToken));

    expect(response.status).toBe(200);
    expect(response.body.data.accounts).toEqual([
      expect.objectContaining({ provider: "google", emailAtLinkTime: user.email }),
    ]);
  });
});
