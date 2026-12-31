import { describe, expect, it } from "vitest";

import { recordRequests } from "../testing/recordRequests";
import { createNotificationsApi } from "./index";

describe("createNotificationsApi", () => {
  it("limits the feed, the count and mark-all-read to its scope", async () => {
    const { client, requests } = recordRequests({ count: 3 });
    const notificationsApi = createNotificationsApi(client, { scope: "tenant" });

    await notificationsApi.list({ limit: 10 });
    expect(await notificationsApi.unreadCount()).toBe(3);
    await notificationsApi.markAllRead();

    expect(requests).toMatchObject([
      { method: "get", url: "/notifications", params: { limit: 10, scope: "tenant" } },
      { method: "get", url: "/notifications/unread-count", params: { scope: "tenant" } },
      { method: "patch", url: "/notifications/read-all", params: { scope: "tenant" } },
    ]);
  });

  it("asks for every notification when no scope is given", async () => {
    const { client, requests } = recordRequests({ notifications: [], nextCursor: null });

    await createNotificationsApi(client).list();

    expect(requests[0]?.params).toEqual({});
  });

  it("marks one notification as read", async () => {
    const { client, requests } = recordRequests({});

    await createNotificationsApi(client).markRead("notification-1");

    expect(requests).toMatchObject([
      { method: "patch", url: "/notifications/notification-1/read" },
    ]);
  });

  it("reads and changes preferences", async () => {
    const preferences = [{ type: "LOOK_LIKED", enabled: true, pushEnabled: true }];
    const { client, requests } = recordRequests({ preferences });
    const notificationsApi = createNotificationsApi(client);

    expect(await notificationsApi.listPreferences()).toEqual(preferences);
    await notificationsApi.setPreference("LOOK_LIKED", { enabled: false });

    expect(requests[1]).toMatchObject({
      method: "patch",
      url: "/notifications/preferences/LOOK_LIKED",
      body: { enabled: false },
    });
  });
});
