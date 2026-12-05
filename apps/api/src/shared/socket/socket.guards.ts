import type { ExtendedError } from "socket.io";

import logger from "#lib/winston.utils.js";
import { describeError } from "#redis/redis.utils.js";

import { MAX_ROOMS_PER_SOCKET, SOCKET_INBOUND_EVENT_LIMIT } from "./socket.keys.js";
type InboundEventVerdict = "deliver" | "drop" | "disconnect";

type GuardedSocket = {
  id: string;
  connected: boolean;
  use(middleware: (event: unknown, deliverEvent: () => void) => void): unknown;
  on(eventName: "error", listener: (error: Error) => void): unknown;
  disconnect(shouldCloseConnection: boolean): unknown;
};

type RoomMember = {
  rooms: ReadonlySet<string>;
  join(room: string): unknown;
};

const NO_EVENTS = 0;
const ONE_EVENT = 1;

export const createInboundEventMeter = () => {
  let windowStartedAtMs = Date.now();
  let eventsInWindow = NO_EVENTS;

  return (): InboundEventVerdict => {
    const nowMs = Date.now();
    if (nowMs - windowStartedAtMs >= SOCKET_INBOUND_EVENT_LIMIT.WINDOW_MS) {
      windowStartedAtMs = nowMs;
      eventsInWindow = NO_EVENTS;
    }
    eventsInWindow += ONE_EVENT;

    if (eventsInWindow <= SOCKET_INBOUND_EVENT_LIMIT.MAX_EVENTS) return "deliver";
    if (eventsInWindow <= SOCKET_INBOUND_EVENT_LIMIT.DISCONNECT_ABOVE_EVENTS) return "drop";
    return "disconnect";
  };
};

export const guardInboundEvents = (socket: GuardedSocket, next: (err?: ExtendedError) => void) => {
  const measureInboundEvent = createInboundEventMeter();

  socket.use((_event, deliverEvent) => {
    const verdict = measureInboundEvent();
    if (verdict === "deliver") return deliverEvent();
    if (verdict === "disconnect" && socket.connected) {
      logger.warn(`Socket disconnected for sending too many events: socket=${socket.id}`);
      socket.disconnect(true);
    }
  });

  socket.on("error", (error) => {
    logger.warn(`Socket error: socket=${socket.id} ${describeError(error)}`);
  });

  next();
};

export const joinRoomWithinLimit = async (socket: RoomMember, room: string): Promise<void> => {
  if (!socket.rooms.has(room) && socket.rooms.size >= MAX_ROOMS_PER_SOCKET) return;
  await socket.join(room);
};
