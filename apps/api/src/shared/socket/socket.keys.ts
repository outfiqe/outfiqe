import type { LeaderboardCategory } from "#constants/leaderboard.constants.js";
import type { CreatorLeaderboardCategory } from "#generated/prisma/enums.js";

export const EXPLORE_ROOM = "explore";

export const userRoom = (userId: string): string => `user:${userId}`;

export const leaderboardRoom = (category: LeaderboardCategory): string => `leaderboard:${category}`;

export const creatorLeaderboardRoom = (category: CreatorLeaderboardCategory): string =>
  `leaderboard:creator:${category}`;

export const commentsRoom = (lookId: string): string => `comments:${lookId}`;

export const conversationRoom = (conversationId: string): string =>
  `conversation:${conversationId}`;

export const outfitRoom = (outfitId: string): string => `outfit:${outfitId}`;

export const SOCKET_EVENTS = {
  LOOK_CREATED: "look:created",
  FEED_SYNC_REQUEST: "feed:sync:request",
  FEED_SYNC_RESULT: "feed:sync:result",
  LEADERBOARD_UPDATED: "leaderboard:updated",
  LEADERBOARD_SUBSCRIBE: "leaderboard:subscribe",
  LEADERBOARD_UNSUBSCRIBE: "leaderboard:unsubscribe",
  CREATOR_LEADERBOARD_UPDATED: "creator-leaderboard:updated",
  CREATOR_LEADERBOARD_SUBSCRIBE: "creator-leaderboard:subscribe",
  CREATOR_LEADERBOARD_UNSUBSCRIBE: "creator-leaderboard:unsubscribe",
  ACHIEVEMENT_UNLOCKED: "achievement:unlocked",
  LEVEL_UP: "level:up",
  NOTIFICATION_CREATED: "notification:created",
  NOTIFICATION_UPDATED: "notification:updated",
  NOTIFICATION_READ: "notification:read",
  NOTIFICATION_READ_ALL: "notification:read-all",
  COMMENTS_SUBSCRIBE: "comments:subscribe",
  COMMENTS_UNSUBSCRIBE: "comments:unsubscribe",
  COMMENT_CREATED: "comment:created",
  COMMENT_REPLY_CREATED: "comment:reply:created",
  CHAT_SETTINGS_UPDATED: "chat:settings:updated",
  CHAT_BLOCK_LIST_UPDATED: "chat:block-list:updated",
  CONVERSATION_SUBSCRIBE: "conversation:subscribe",
  CONVERSATION_UNSUBSCRIBE: "conversation:unsubscribe",
  MESSAGE_CREATED: "message:created",
  CONVERSATION_UPDATED: "conversation:updated",
  CONVERSATION_REMOVED: "conversation:removed",
  PRESENCE_CHANGED: "presence:changed",
  ACCOUNT_SUSPENDED: "account:suspended",
  OUTFIT_SUBSCRIBE: "outfit:subscribe",
  OUTFIT_UNSUBSCRIBE: "outfit:unsubscribe",
  OUTFIT_SYNC: "outfit:sync",
  OUTFIT_SYNC_RESULT: "outfit:sync-result",
  OUTFIT_UPDATED: "outfit:updated",
  OUTFIT_REMOVED: "outfit:removed",
  OUTFIT_AVAILABILITY_CHANGED: "outfit:availability-changed",
} as const;

export const OUTFIT_SOCKET_RATE_LIMIT = {
  NAMESPACE: "socket-outfit",
  WINDOW_MS: 60_000,
  MAX_MESSAGES: 60,
} as const;

export const SOCKET_RATE_LIMIT = {
  NAMESPACE: "socket-connect",
  WINDOW_MS: 60_000,
  MAX_CONNECTIONS: 60,
} as const;

export const SOCKET_INBOUND_EVENT_LIMIT = {
  WINDOW_MS: 10_000,
  MAX_EVENTS: 100,
  DISCONNECT_ABOVE_EVENTS: 300,
} as const;

export const MAX_ROOMS_PER_SOCKET = 100;

export const MAX_SOCKET_MESSAGE_BYTES = 16 * 1024;
