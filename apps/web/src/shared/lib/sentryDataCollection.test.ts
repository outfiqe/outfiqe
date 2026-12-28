import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const initSentry = vi.hoisted(() => vi.fn());

vi.mock("@sentry/nextjs", () => ({ init: initSentry, captureRequestError: vi.fn() }));
vi.mock("@/features/analytics/utils/analyticsClient", () => ({ initAnalytics: vi.fn() }));

const TEST_DSN = "https://public@sentry.example/1";

const PERSONAL_DATA_TURNED_OFF = {
  userInfo: false,
  cookies: false,
  httpBodies: [],
  databaseQueryData: false,
};

describe("Sentry data collection", () => {
  beforeEach(() => {
    vi.resetModules();
    initSentry.mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("leaves personal data out of server reports", async () => {
    vi.stubEnv("SENTRY_DSN", TEST_DSN);
    const { register } = await import("@/instrumentation");

    register();

    expect(initSentry).toHaveBeenCalledWith(
      expect.objectContaining({
        dataCollection: expect.objectContaining(PERSONAL_DATA_TURNED_OFF),
      }),
    );
  });

  it("leaves personal data out of browser reports", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", TEST_DSN);

    await import("@/instrumentation-client");

    expect(initSentry).toHaveBeenCalledWith(
      expect.objectContaining({
        dataCollection: expect.objectContaining(PERSONAL_DATA_TURNED_OFF),
      }),
    );
  });
});
