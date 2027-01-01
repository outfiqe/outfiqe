import axios, { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "./index";

const OK_STATUS = 200;
const UNAUTHORIZED_STATUS = 401;
const FORBIDDEN_STATUS = 403;

const respondWith = (responseBody: unknown) =>
  vi.fn(async (config: InternalAxiosRequestConfig) => ({
    data: responseBody,
    status: OK_STATUS,
    statusText: "OK",
    headers: {},
    config,
  }));

const rejectWith = (status: number, errorBody: unknown) => (config: InternalAxiosRequestConfig) =>
  Promise.reject(
    new AxiosError("Request failed", undefined, config, undefined, {
      status,
      statusText: "Failed",
      data: errorBody,
      headers: {},
      config,
    }),
  );

const refreshReturning = (accessToken: string) =>
  vi.spyOn(axios, "post").mockResolvedValue({ data: { data: { accessToken } } });

describe("createApiClient", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each(["get", "del"] as const)("returns the response envelope from %s", async (method) => {
    const envelope = { success: true, message: "ok", data: { id: "look-1" } };
    const adapter = respondWith(envelope);

    const response = await createApiClient({ baseURL: "/api" })[method]("/looks/1", { adapter });

    expect(response).toEqual(envelope);
  });

  it.each(["post", "put", "patch"] as const)("sends the body with %s", async (method) => {
    const adapter = respondWith({ success: true, message: "ok", data: null });

    await createApiClient({ baseURL: "/api" })[method]("/looks", { title: "Dashain" }, { adapter });

    const [sentRequest] = adapter.mock.calls[0] ?? [];
    expect(sentRequest?.method).toBe(method);
    expect(sentRequest?.data).toBe(JSON.stringify({ title: "Dashain" }));
  });

  it("asks for a blob when downloading a file", async () => {
    const adapter = respondWith("csv");

    const file = await createApiClient({ baseURL: "/api" }).getBlob("/export", { adapter });

    expect(file).toBe("csv");
    expect(adapter.mock.calls[0]?.[0].responseType).toBe("blob");
  });

  it("sends the access token and the CSRF token", async () => {
    vi.stubGlobal("document", { cookie: "theme=dark; csrf_token=abc%3D1" });
    const adapter = respondWith({});
    const client = createApiClient({ baseURL: "/api" });
    client.setAccessToken("token-1");

    await client.get("/me", { adapter });

    const sentHeaders = adapter.mock.calls[0]?.[0].headers;
    expect(client.getAccessToken()).toBe("token-1");
    expect(sentHeaders?.get("Authorization")).toBe("Bearer token-1");
    expect(sentHeaders?.get("X-CSRF-Token")).toBe("abc=1");
  });

  it("refreshes an expired token once and repeats the request", async () => {
    vi.stubGlobal("document", { cookie: "csrf_token=csrf-1" });
    const refresh = refreshReturning("fresh-token");
    const succeed = respondWith({ data: "orders" });
    const adapter = vi
      .fn(succeed)
      .mockImplementationOnce(rejectWith(UNAUTHORIZED_STATUS, { code: "TOKEN_EXPIRED" }));

    const client = createApiClient({ baseURL: "/api" });
    const orders = await client.get("/orders", { adapter });

    expect(orders).toEqual({ data: "orders" });
    expect(refresh).toHaveBeenCalledWith(
      "/api/auth/refresh",
      {},
      { withCredentials: true, headers: { "X-CSRF-Token": "csrf-1" } },
    );
    expect(client.getAccessToken()).toBe("fresh-token");
  });

  it("shares one refresh between callers that ask at the same time", async () => {
    const refresh = refreshReturning("fresh-token");
    const client = createApiClient({ baseURL: "/api" });

    await Promise.all([client.refresh(), client.refresh()]);

    expect(refresh).toHaveBeenCalledOnce();
  });

  it("holds a request until the session check finishes", async () => {
    const adapter = respondWith({});
    const client = createApiClient({ baseURL: "/api" });
    let finishSessionCheck = () => {};
    client.waitForSession(
      new Promise<void>((resolve) => {
        finishSessionCheck = resolve;
      }).then(() => client.setAccessToken("session-token")),
    );

    const pendingRequest = client.get("/orders", { adapter });
    await client.get("/auth/session", { adapter });
    expect(adapter).toHaveBeenCalledOnce();

    finishSessionCheck();
    await pendingRequest;

    expect(adapter.mock.calls[1]?.[0].headers.get("Authorization")).toBe("Bearer session-token");
  });

  it("tells the app when the account is suspended", async () => {
    const showSuspension = vi.fn();
    const suspension = { reason: "Spam", expiresAt: null };
    const client = createApiClient({ baseURL: "/api" });
    client.setSuspendedHandler(showSuspension);

    await expect(
      client.get("/me", {
        adapter: rejectWith(FORBIDDEN_STATUS, {
          code: "ACCOUNT_SUSPENDED",
          message: "Suspended",
          details: suspension,
        }),
      }),
    ).rejects.toMatchObject({ code: "ACCOUNT_SUSPENDED", status: FORBIDDEN_STATUS });
    expect(showSuspension).toHaveBeenCalledWith(suspension);
  });

  it("tells the app which documents still need to be accepted", async () => {
    const askForAgreement = vi.fn();
    const agreement = { pendingDocuments: [{ slug: "terms" }] };
    const client = createApiClient({ baseURL: "/api" });
    client.setAgreementRequiredHandler(askForAgreement);

    await expect(
      client.get("/me", {
        adapter: rejectWith(FORBIDDEN_STATUS, { code: "AGREEMENT_REQUIRED", details: agreement }),
      }),
    ).rejects.toMatchObject({ code: "AGREEMENT_REQUIRED" });
    expect(askForAgreement).toHaveBeenCalledWith(agreement);
  });

  it("uses a safe code when the server never answered", async () => {
    const client = createApiClient({ baseURL: "/api" });

    await expect(
      client.get("/me", {
        adapter: () => Promise.reject(new AxiosError("Network Error")),
        headers: new AxiosHeaders(),
      }),
    ).rejects.toMatchObject({ code: "UNKNOWN_ERROR", message: "Network Error" });
  });
});
