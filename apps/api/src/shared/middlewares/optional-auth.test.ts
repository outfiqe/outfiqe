import type { NextFunction, Request, Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";

const resolveOptionalPrincipalMock = vi.hoisted(() => vi.fn());

vi.mock("./resolve-optional-principal.js", () => ({
  resolveOptionalPrincipal: resolveOptionalPrincipalMock,
}));
vi.mock("#lib/route-docs.utils.js", () => ({ describeRouteHandler: vi.fn() }));

const { optionalAuth } = await import("./optional-auth.js");

const customer = { userId: "user-1", role: "CUSTOMER" };
const readOnlyImpersonation = {
  ...customer,
  impersonation: {
    sessionId: "session-1",
    byUserId: "staff-1",
    organizationId: "organization-1",
    scope: "read",
  },
};

const authenticate = async (method: string, authorization?: string) => {
  const req = { method, headers: { authorization } } as Request;
  const res = { locals: {} } as Response;
  const next: NextFunction = vi.fn();
  await optionalAuth(req, res, next);
  expect(next).toHaveBeenCalledExactlyOnceWith();
  return res.locals.auth;
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe("optionalAuth", () => {
  it("continues anonymously without a bearer token", async () => {
    await expect(authenticate("POST")).resolves.toBeUndefined();
    expect(resolveOptionalPrincipalMock).not.toHaveBeenCalled();
  });

  it("continues anonymously when the token resolves to nobody", async () => {
    resolveOptionalPrincipalMock.mockResolvedValue(null);

    await expect(authenticate("POST", "Bearer token")).resolves.toBeUndefined();
  });

  it("attaches the resolved principal", async () => {
    resolveOptionalPrincipalMock.mockResolvedValue(customer);

    await expect(authenticate("POST", "Bearer token")).resolves.toEqual(customer);
  });

  it("keeps a read-only impersonation on a read request", async () => {
    resolveOptionalPrincipalMock.mockResolvedValue(readOnlyImpersonation);

    await expect(authenticate("GET", "Bearer token")).resolves.toEqual(readOnlyImpersonation);
  });

  it("continues anonymously when a read-only impersonation writes", async () => {
    resolveOptionalPrincipalMock.mockResolvedValue(readOnlyImpersonation);

    await expect(authenticate("POST", "Bearer token")).resolves.toBeUndefined();
  });
});
