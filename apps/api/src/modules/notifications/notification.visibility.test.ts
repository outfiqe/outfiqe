import { describe, expect, it } from "vitest";

import { NotificationType } from "#generated/prisma/enums.js";

import type { NotificationRecord } from "./notification.types.js";
import { peopleReferencedBy, redactHiddenPeople } from "./notification.visibility.js";

const snapshot = (id: string) => ({
  id,
  name: `Person ${id}`,
  handle: id,
  avatarUrl: null,
  isCreator: false,
});

const buildRecord = (overrides: Partial<NotificationRecord>): NotificationRecord => ({
  id: "notification-1",
  recipientId: "recipient-1",
  actorId: "shown",
  type: NotificationType.LOOK_LIKED,
  entityType: null,
  entityId: null,
  targetSurface: null,
  targetPath: null,
  organizationId: null,
  metadata: {},
  groupKey: null,
  actorCount: 2,
  isRead: false,
  readAt: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  ...overrides,
});

const HIDDEN = [{ id: "hidden", handle: "hidden" }];

describe("redactHiddenPeople", () => {
  it("drops a hidden person from a grouped notification", () => {
    const record = buildRecord({
      metadata: { recentActors: [snapshot("hidden"), snapshot("shown")] },
    });

    expect(redactHiddenPeople(record, HIDDEN).metadata.recentActors).toEqual([snapshot("shown")]);
  });

  it("keeps a message notification under the deactivated name", () => {
    const record = buildRecord({
      type: NotificationType.NEW_MESSAGE,
      metadata: { actor: snapshot("hidden"), messagePreview: "see you" },
    });

    const { metadata } = redactHiddenPeople(record, HIDDEN);

    expect(metadata.actor).toMatchObject({ name: "Deactivated account", handle: "" });
    expect(metadata.messagePreview).toBe("see you");
  });

  it("removes the preview and link of a look owned by a hidden person", () => {
    const record = buildRecord({
      targetPath: "/creator/hidden",
      metadata: { lookOwnerHandle: "hidden", lookImageUrl: "https://cdn.test/look.jpg" },
    });

    const redacted = redactHiddenPeople(record, HIDDEN);

    expect(redacted.targetPath).toBeNull();
    expect(redacted.metadata).toEqual({});
  });

  it("returns the same record when nobody in it is hidden", () => {
    const record = buildRecord({ metadata: { actor: snapshot("shown") } });

    expect(redactHiddenPeople(record, HIDDEN)).toBe(record);
    expect(peopleReferencedBy([record])).toEqual({ ids: ["shown"], handles: [] });
  });
});
