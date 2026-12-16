import { beforeEach, describe, expect, it, vi } from "vitest";

import type * as VerifyTokenUtils from "#lib/verify-token.utils.js";
import { AppError } from "#middlewares/error-handler.js";

import type { SocketData } from "./socket.types.js";

const verifyTokenMock = vi.hoisted(() => vi.fn());
const resolveImpersonationMock = vi.hoisted(() => vi.fn());
const loggerMock = vi.hoisted(() => ({ error: vi.fn() }));
const isAccountMarkedClosedMock = vi.hoisted(() => vi.fn());

vi.mock("#config/token.config.js", () => ({ TOKEN: {} }));
vi.mock("#lib/verify-token.utils.js", async (importOriginal) => ({
  ...(await importOriginal<typeof VerifyTokenUtils>()),
  verifyToken: verifyTokenMock,
}));
vi.mock("#middlewares/resolve-impersonation.js", () => ({
  resolveImpersonation: resolveImpersonationMock,
}));
vi.mock("#middlewares/error-handler.js", () => ({ AppError: class extends Error {} }));
vi.mock("#lib/winston.utils.js", () => ({ default: loggerMock }));
vi.mock("#redis/redis.utils.js", () => ({ describeError: String }));
vi.mock("#redis/closed-account.js", () => ({ isAccountMarkedClosed: isAccountMarkedClosedMock }));

const { socketAuth } = await import("./socket.auth.js");

const actor = { sub: "staff-1", via: "impersonation", sid: "session-1", scope: "read" };
const impersonation = {
  sessionId: "session-1",
  byUserId: "staff-1",
  organizationId: "organization-1",
  scope: "read",
};

const authenticate = async (token: unknown) => {
  const data: SocketData = { auth: null };
  const socket = { handshake: { auth: { token } }, data };
  const next = vi.fn();
  await socketAuth(socket, next);
  expect(next).toHaveBeenCalledExactlyOnceWith();
  return socket.data.auth;
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe("socketAuth", () => {
  it("treats a connection without a token as a guest", async () => {
    await expect(authenticate(undefined)).resolves.toBeNull();
  });

  it("signs in a valid access token", async () => {
    verifyTokenMock.mockReturnValue({ sub: "user-1", role: "CUSTOMER" });

    await expect(authenticate("token")).resolves.toEqual({ userId: "user-1", role: "CUSTOMER" });
    expect(resolveImpersonationMock).not.toHaveBeenCalled();
  });

  it("treats a closed account as a guest", async () => {
    verifyTokenMock.mockReturnValue({ sub: "user-1", role: "CUSTOMER" });
    isAccountMarkedClosedMock.mockResolvedValue(true);

    await expect(authenticate("token")).resolves.toBeNull();
  });

  it("treats a token carrying a purpose claim as a guest", async () => {
    verifyTokenMock.mockReturnValue({
      sub: "user-1",
      role: "CUSTOMER",
      purpose: "PASSWORD_RESET",
    });

    await expect(authenticate("token")).resolves.toBeNull();
  });

  it("signs in a live impersonation session with its context", async () => {
    verifyTokenMock.mockReturnValue({ sub: "user-1", role: "ADMIN", act: actor });
    resolveImpersonationMock.mockResolvedValue(impersonation);

    await expect(authenticate("token")).resolves.toEqual({
      userId: "user-1",
      role: "ADMIN",
      impersonation,
    });
    expect(resolveImpersonationMock).toHaveBeenCalledWith(actor, "user-1");
  });

  it("treats an ended impersonation session as a guest", async () => {
    verifyTokenMock.mockReturnValue({ sub: "user-1", role: "ADMIN", act: actor });
    resolveImpersonationMock.mockRejectedValue(new AppError("IMPERSONATION_ENDED", "ended", 401));

    await expect(authenticate("token")).resolves.toBeNull();
    expect(loggerMock.error).not.toHaveBeenCalled();
  });

  it("stays a guest and logs when the session lookup fails", async () => {
    verifyTokenMock.mockReturnValue({ sub: "user-1", role: "ADMIN", act: actor });
    resolveImpersonationMock.mockRejectedValue(new Error("database unavailable"));

    await expect(authenticate("token")).resolves.toBeNull();
    expect(loggerMock.error).toHaveBeenCalledOnce();
  });
});
