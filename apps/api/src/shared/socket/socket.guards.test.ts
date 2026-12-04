import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const loggerMock = vi.hoisted(() => ({ warn: vi.fn() }));

vi.mock("#lib/winston.utils.js", () => ({ default: loggerMock }));
vi.mock("#redis/redis.utils.js", () => ({ describeError: String }));

const { guardInboundEvents, joinRoomWithinLimit } = await import("./socket.guards.js");
const { MAX_ROOMS_PER_SOCKET, SOCKET_INBOUND_EVENT_LIMIT } = await import("./socket.keys.js");

const { MAX_EVENTS, DISCONNECT_ABOVE_EVENTS, WINDOW_MS } = SOCKET_INBOUND_EVENT_LIMIT;

type EventMiddleware = (event: unknown, deliverEvent: () => void) => void;

const connectGuardedSocket = () => {
  const middlewares: EventMiddleware[] = [];
  const errorListeners: ((error: Error) => void)[] = [];
  const socket = {
    id: "socket-1",
    connected: true,
    use: (middleware: EventMiddleware) => middlewares.push(middleware),
    on: (_eventName: "error", listener: (error: Error) => void) => errorListeners.push(listener),
    disconnect: vi.fn(),
  };
  const next = vi.fn();
  guardInboundEvents(socket, next);

  const deliverEvent = vi.fn();
  const sendEvents = (count: number) => {
    for (let sent = 0; sent < count; sent += 1) {
      for (const middleware of middlewares) middleware(["any:event"], deliverEvent);
    }
  };
  return { socket, next, errorListeners, deliverEvent, sendEvents };
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("guardInboundEvents", () => {
  it("delivers every event up to the limit and drops the excess", () => {
    const { socket, next, deliverEvent, sendEvents } = connectGuardedSocket();

    sendEvents(MAX_EVENTS + 5);

    expect(next).toHaveBeenCalledOnce();
    expect(deliverEvent).toHaveBeenCalledTimes(MAX_EVENTS);
    expect(socket.disconnect).not.toHaveBeenCalled();
  });

  it("delivers again once the window has passed", () => {
    const { deliverEvent, sendEvents } = connectGuardedSocket();

    sendEvents(MAX_EVENTS + 1);
    vi.advanceTimersByTime(WINDOW_MS);
    sendEvents(1);

    expect(deliverEvent).toHaveBeenCalledTimes(MAX_EVENTS + 1);
  });

  it("disconnects a socket that keeps sending past the dropping range", () => {
    const { socket, sendEvents } = connectGuardedSocket();

    sendEvents(DISCONNECT_ABOVE_EVENTS + 1);

    expect(socket.disconnect).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("listens for error events so one sent by a client is logged instead of thrown", () => {
    const { errorListeners } = connectGuardedSocket();

    expect(errorListeners).toHaveLength(1);
    for (const listener of errorListeners) listener(new Error("sent by the client"));

    expect(loggerMock.warn).toHaveBeenCalledOnce();
  });
});

describe("joinRoomWithinLimit", () => {
  const memberOf = (roomCount: number) => ({
    rooms: new Set(Array.from({ length: roomCount }, (_unused, index) => `room-${index}`)),
    join: vi.fn(),
  });

  it("joins while the socket is below the room limit", async () => {
    const socket = memberOf(MAX_ROOMS_PER_SOCKET - 1);

    await joinRoomWithinLimit(socket, "comments:new");

    expect(socket.join).toHaveBeenCalledWith("comments:new");
  });

  it("refuses a new room once the limit is reached", async () => {
    const socket = memberOf(MAX_ROOMS_PER_SOCKET);

    await joinRoomWithinLimit(socket, "comments:new");

    expect(socket.join).not.toHaveBeenCalled();
  });

  it("still allows rejoining a room the socket is already in", async () => {
    const socket = memberOf(MAX_ROOMS_PER_SOCKET);

    await joinRoomWithinLimit(socket, "room-0");

    expect(socket.join).toHaveBeenCalledWith("room-0");
  });
});
