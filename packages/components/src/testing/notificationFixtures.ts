import type { NotificationsApi } from "@outfiqe/client";
import type { Notification } from "@outfiqe/types";

export const buildNotification = (overrides: Partial<Notification> = {}): Notification => ({
  id: "notification-1",
  recipientId: "user-1",
  actorId: null,
  type: "NEW_ORDER",
  entityType: null,
  entityId: null,
  targetSurface: null,
  targetPath: null,
  organizationId: null,
  metadata: {},
  groupKey: null,
  actorCount: 1,
  isRead: false,
  readAt: null,
  createdAt: "2026-09-08T10:00:00.000Z",
  updatedAt: "2026-09-08T10:00:00.000Z",
  ...overrides,
});

export const buildNotificationsApi = (
  overrides: Partial<NotificationsApi> = {},
): NotificationsApi => ({
  list: async () => ({ notifications: [], nextCursor: null }),
  unreadCount: async () => 0,
  markRead: async () => {},
  markAllRead: async () => {},
  listPreferences: async () => [],
  setPreference: async () => {},
  ...overrides,
});
