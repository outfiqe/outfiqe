import { subscribeToDomainEvent } from "#events/event-bus.consumer.js";
import { DomainEvents } from "#events/event-bus.js";
import logger from "#lib/winston.utils.js";
import { describeError } from "#redis/redis.utils.js";
import { joinRoomWithinLimit } from "#socket/socket.guards.js";
import { creatorLeaderboardRoom, SOCKET_EVENTS } from "#socket/socket.keys.js";
import { getIO } from "#socket/socket.server.js";
import type { CreatorLeaderboardUpdatedPayload } from "#socket/socket.types.js";

import { creatorLeaderboardSubscriptionSchema } from "./creator-leaderboard.schemas.js";
import { creatorLeaderboardService } from "./creator-leaderboard.service.js";

export const registerCreatorLeaderboardSocketHandlers = (): void => {
  getIO().on("connection", (socket) => {
    socket.on(SOCKET_EVENTS.CREATOR_LEADERBOARD_SUBSCRIBE, (rawPayload: unknown) => {
      const parsed = creatorLeaderboardSubscriptionSchema.safeParse(rawPayload);
      if (parsed.success) {
        void joinRoomWithinLimit(socket, creatorLeaderboardRoom(parsed.data.category));
      }
    });

    socket.on(SOCKET_EVENTS.CREATOR_LEADERBOARD_UNSUBSCRIBE, (rawPayload: unknown) => {
      const parsed = creatorLeaderboardSubscriptionSchema.safeParse(rawPayload);
      if (parsed.success) void socket.leave(creatorLeaderboardRoom(parsed.data.category));
    });
  });
};

export const registerCreatorLeaderboardEventConsumer = (): void => {
  subscribeToDomainEvent({
    event: DomainEvents.LEADERBOARD_CREATOR_UPDATED,
    groupName: "socket-broadcast",
    handler: async (event): Promise<void> => {
      try {
        const snapshot = await creatorLeaderboardService.getTop(event.category);
        const payload: CreatorLeaderboardUpdatedPayload = {
          category: snapshot.category,
          week: snapshot.week,
          entries: snapshot.entries,
        };
        getIO()
          .to(creatorLeaderboardRoom(event.category))
          .emit(SOCKET_EVENTS.CREATOR_LEADERBOARD_UPDATED, payload);
      } catch (error) {
        logger.error(`Failed to broadcast muse leaderboard update: ${describeError(error)}`);
      }
    },
  });
};
