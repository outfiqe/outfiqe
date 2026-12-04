import { subscribeToDomainEvent } from "#events/event-bus.consumer.js";
import { DomainEvents } from "#events/event-bus.js";
import logger from "#lib/winston.utils.js";
import { describeError } from "#redis/redis.utils.js";
import { joinRoomWithinLimit } from "#socket/socket.guards.js";
import { leaderboardRoom, SOCKET_EVENTS } from "#socket/socket.keys.js";
import { getIO } from "#socket/socket.server.js";
import type { LeaderboardUpdatedPayload } from "#socket/socket.types.js";

import { leaderboardSubscriptionSchema } from "./leaderboard.schemas.js";
import { leaderboardService } from "./leaderboard.service.js";

export const registerLeaderboardSocketHandlers = (): void => {
  getIO().on("connection", (socket) => {
    socket.on(SOCKET_EVENTS.LEADERBOARD_SUBSCRIBE, (rawPayload: unknown) => {
      const parsed = leaderboardSubscriptionSchema.safeParse(rawPayload);
      if (parsed.success) {
        void joinRoomWithinLimit(socket, leaderboardRoom(parsed.data.category));
      }
    });

    socket.on(SOCKET_EVENTS.LEADERBOARD_UNSUBSCRIBE, (rawPayload: unknown) => {
      const parsed = leaderboardSubscriptionSchema.safeParse(rawPayload);
      if (parsed.success) void socket.leave(leaderboardRoom(parsed.data.category));
    });
  });
};

export const registerLeaderboardEventConsumer = (): void => {
  subscribeToDomainEvent({
    event: DomainEvents.LEADERBOARD_BRAND_UPDATED,
    groupName: "socket-broadcast",
    handler: async (event): Promise<void> => {
      try {
        const snapshot = await leaderboardService.getTop(event.category);
        const payload: LeaderboardUpdatedPayload = {
          category: snapshot.category,
          week: snapshot.week,
          entries: snapshot.entries,
        };
        getIO()
          .to(leaderboardRoom(event.category))
          .emit(SOCKET_EVENTS.LEADERBOARD_UPDATED, payload);
      } catch (error) {
        logger.error(`Failed to broadcast leaderboard update: ${describeError(error)}`);
      }
    },
  });
};
