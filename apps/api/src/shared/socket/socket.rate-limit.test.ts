import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  incrWithExpiry: vi.fn(),
  logError: vi.fn(),
}));

vi.mock("#config/env.config.js", () => ({ env: {} }));
vi.mock("#lib/winston.utils.js", () => ({ default: { error: mocks.logError } }));
vi.mock("#redis/redis.client.js", () => ({ redis: { incrWithExpiry: mocks.incrWithExpiry } }));
vi.mock("#redis/redis.utils.js", () => ({ describeError: String }));

const { socketConnectionRateLimit } = await import("./socket.rate-limit.js");
const { SOCKET_RATE_LIMIT } = await import("./socket.keys.js");

const PROXY_ADDRESS = "172.18.0.2";
const VISITOR_ADDRESS = "103.129.10.20";

const connect = async (headers: Record<string, string>) => {
  const next = vi.fn();
  await socketConnectionRateLimit({ handshake: { headers, address: PROXY_ADDRESS } }, next);
  return next;
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.incrWithExpiry.mockResolvedValue(1);
});

describe("socketConnectionRateLimit", () => {
  it("counts each visitor behind the proxy separately", async () => {
    await connect({ "x-forwarded-for": `10.0.0.1, ${VISITOR_ADDRESS}` });

    expect(mocks.incrWithExpiry).toHaveBeenCalledWith(
      `ratelimit:${SOCKET_RATE_LIMIT.NAMESPACE}:${VISITOR_ADDRESS}`,
      SOCKET_RATE_LIMIT.WINDOW_MS,
    );
  });

  it("allows the last connection inside the limit and refuses the next", async () => {
    mocks.incrWithExpiry.mockResolvedValue(SOCKET_RATE_LIMIT.MAX_CONNECTIONS);
    expect(await connect({})).toHaveBeenCalledExactlyOnceWith();

    mocks.incrWithExpiry.mockResolvedValue(SOCKET_RATE_LIMIT.MAX_CONNECTIONS + 1);
    expect(await connect({})).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
  });

  it("lets the connection through when Redis is unavailable", async () => {
    mocks.incrWithExpiry.mockRejectedValue(new Error("redis down"));

    expect(await connect({})).toHaveBeenCalledExactlyOnceWith();
    expect(mocks.logError).toHaveBeenCalledOnce();
  });
});
