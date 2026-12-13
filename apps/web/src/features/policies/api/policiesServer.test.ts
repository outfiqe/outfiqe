import type { PublicPolicyVersion } from "@outfiqe/types";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { captureExceptionMock, serverApiRequestMock } = vi.hoisted(() => ({
  captureExceptionMock: vi.fn(),
  serverApiRequestMock: vi.fn(),
}));

vi.mock("@sentry/nextjs", () => ({ captureException: captureExceptionMock }));
vi.mock("@/shared/lib/serverApiClient", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  serverApiRequest: serverApiRequestMock,
}));

const { ServerApiError } = await import("@/shared/lib/serverApiClient");
const { getCurrentPolicyServer } = await import("./policiesServer");

const publishedTerms: PublicPolicyVersion = {
  id: "version-1",
  documentType: "TERMS_OF_SERVICE",
  versionNumber: 3,
  title: "Terms of service",
  effectiveAt: "2026-12-01T00:00:00.000Z",
  changeSummary: null,
  requiresReacceptance: false,
  publishedAt: "2026-11-20T00:00:00.000Z",
  body: "Body",
};

describe("getCurrentPolicyServer", () => {
  beforeEach(() => {
    serverApiRequestMock.mockReset();
    captureExceptionMock.mockReset();
  });

  it("returns the published version when the API has one", async () => {
    serverApiRequestMock.mockResolvedValue(publishedTerms);

    await expect(getCurrentPolicyServer("TERMS_OF_SERVICE")).resolves.toEqual({
      status: "current",
      policy: publishedTerms,
    });
    expect(captureExceptionMock).not.toHaveBeenCalled();
  });

  it("reports none, without logging, when the API says nothing is published", async () => {
    serverApiRequestMock.mockRejectedValue(
      new ServerApiError("This document version doesn't exist.", "POLICY_VERSION_NOT_FOUND"),
    );

    await expect(getCurrentPolicyServer("TERMS_OF_SERVICE")).resolves.toEqual({ status: "none" });
    expect(captureExceptionMock).not.toHaveBeenCalled();
  });

  it.each([
    ["a server error", new ServerApiError("Request failed with 503", "UNKNOWN_ERROR")],
    ["a network failure", new TypeError("fetch failed")],
  ])("reports unavailable and logs the failure on %s", async (_label, failure) => {
    serverApiRequestMock.mockRejectedValue(failure);

    await expect(getCurrentPolicyServer("PRIVACY_POLICY")).resolves.toEqual({
      status: "unavailable",
    });
    expect(captureExceptionMock).toHaveBeenCalledWith(failure, {
      tags: { feature: "policies", documentType: "PRIVACY_POLICY" },
    });
  });
});
