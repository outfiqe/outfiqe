import { createSocketConnection } from "@outfiqe/hooks";
import { beforeEach, describe, expect, it, vi } from "vitest";

const SOCKET_URL = "https://api.example.test";

const { connect, disconnect, io } = vi.hoisted(() => {
  const connect = vi.fn();
  const disconnect = vi.fn();
  return { connect, disconnect, io: vi.fn(() => ({ connect, disconnect })) };
});

vi.mock("socket.io-client", () => ({ io }));

const openConnection = (getAccessToken: () => string | null = () => null) =>
  createSocketConnection({ socketUrl: SOCKET_URL, getAccessToken });

describe("live connection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates one socket, only when it is first needed", () => {
    const { getSocket } = openConnection();
    expect(io).not.toHaveBeenCalled();

    expect(getSocket()).toBe(getSocket());

    expect(io).toHaveBeenCalledTimes(1);
    expect(io).toHaveBeenCalledWith(
      SOCKET_URL,
      expect.objectContaining({ autoConnect: false, withCredentials: true }),
    );
    expect(connect).not.toHaveBeenCalled();
  });

  it("sends the newest access token on every connection attempt", () => {
    let accessToken = "first-token";
    openConnection(() => accessToken).getSocket();
    accessToken = "refreshed-token";

    const sendCredentials = vi.fn();
    expect(io).toHaveBeenCalledWith(
      SOCKET_URL,
      expect.objectContaining({
        auth: expect.toSatisfy((auth: (send: typeof sendCredentials) => void) => {
          auth(sendCredentials);
          return true;
        }),
      }),
    );
    expect(sendCredentials).toHaveBeenCalledWith({ token: "refreshed-token" });
  });

  it("stays connected until the last user of the connection leaves", () => {
    const { acquireSocketConnection, releaseSocketConnection } = openConnection();
    acquireSocketConnection();
    acquireSocketConnection();

    releaseSocketConnection();
    expect(disconnect).not.toHaveBeenCalled();

    releaseSocketConnection();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it("ignores a release when nothing is connected", () => {
    const { acquireSocketConnection, releaseSocketConnection } = openConnection();
    releaseSocketConnection();
    acquireSocketConnection();
    releaseSocketConnection();

    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it("gives the website its own working connection", async () => {
    const { acquireSocketConnection, releaseSocketConnection } = await import("./socketClient");
    acquireSocketConnection();
    releaseSocketConnection();

    expect(connect).toHaveBeenCalledTimes(1);
    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});
