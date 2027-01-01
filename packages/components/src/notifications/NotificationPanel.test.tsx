import type { NotificationsApi } from "@outfiqe/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { buildNotification, buildNotificationsApi } from "../testing/notificationFixtures";
import { NotificationPanel } from "./NotificationPanel";

const renderPanel = (
  apiOverrides: Partial<NotificationsApi> = {},
  { showPushChannel }: { showPushChannel?: boolean } = {},
) => {
  const openNotification = vi.fn();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <NotificationPanel
        notificationsApi={buildNotificationsApi(apiOverrides)}
        onSelect={openNotification}
        showPushChannel={showPushChannel}
      />
    </QueryClientProvider>,
  );
  return { openNotification, user: userEvent.setup() };
};

describe("NotificationPanel", () => {
  it("says there is nothing new when the feed is empty", async () => {
    renderPanel();

    expect(await screen.findByText("You're all caught up")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mark all as read" })).toBeDisabled();
  });

  it("offers a retry when the feed fails to load", async () => {
    const list = vi
      .fn<NotificationsApi["list"]>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue({ notifications: [buildNotification()], nextCursor: null });
    const { user } = renderPanel({ list });

    await user.click(await screen.findByRole("button", { name: "Retry" }));

    expect(await screen.findByText("You received a new order")).toBeInTheDocument();
  });

  it("marks an unread notification as read when it is opened", async () => {
    const markRead = vi.fn(async () => {});
    const notification = buildNotification();
    const { user, openNotification } = renderPanel({
      list: async () => ({ notifications: [notification], nextCursor: null }),
      markRead,
    });

    await user.click(await screen.findByRole("button", { name: /You received a new order/ }));

    expect(openNotification).toHaveBeenCalledWith(notification);
    await waitFor(() => expect(markRead).toHaveBeenCalledWith(notification.id));
  });

  it("opens a read notification without marking it again", async () => {
    const markRead = vi.fn(async () => {});
    const { user, openNotification } = renderPanel({
      list: async () => ({
        notifications: [buildNotification({ isRead: true })],
        nextCursor: null,
      }),
      markRead,
    });

    await user.click(await screen.findByRole("button", { name: /You received a new order/ }));

    expect(openNotification).toHaveBeenCalledOnce();
    expect(markRead).not.toHaveBeenCalled();
  });

  it("marks everything as read", async () => {
    const markAllRead = vi.fn(async () => {});
    const { user } = renderPanel({ unreadCount: async () => 2, markAllRead });
    const markAllButton = screen.getByRole("button", { name: "Mark all as read" });
    await waitFor(() => expect(markAllButton).toBeEnabled());

    await user.click(markAllButton);

    await waitFor(() => expect(markAllRead).toHaveBeenCalledOnce());
  });

  it("loads older notifications", async () => {
    const list = vi.fn<NotificationsApi["list"]>(async ({ cursor } = {}) =>
      cursor
        ? {
            notifications: [buildNotification({ id: "older", type: "WITHDRAW_REQUEST_PAID" })],
            nextCursor: null,
          }
        : { notifications: [buildNotification()], nextCursor: "page-2" },
    );
    const { user } = renderPanel({ list });

    await user.click(await screen.findByRole("button", { name: "Load more" }));

    expect(await screen.findByText("Your withdrawal was paid out")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
  });

  it("changes the in-app and phone settings", async () => {
    const setPreference = vi.fn(async () => {});
    const { user } = renderPanel(
      {
        listPreferences: async () => [{ type: "NEW_ORDER", enabled: true, pushEnabled: false }],
        setPreference,
      },
      { showPushChannel: true },
    );

    await user.click(screen.getByRole("button", { name: "Notification settings" }));
    await user.click(await screen.findByRole("checkbox", { name: "New orders on my phone" }));
    await user.click(screen.getByRole("checkbox", { name: "New orders" }));

    expect(setPreference).toHaveBeenCalledWith("NEW_ORDER", { pushEnabled: true });
    expect(setPreference).toHaveBeenCalledWith("NEW_ORDER", { enabled: false });
    expect(screen.getByRole("button", { name: "Back to notifications" })).toBeInTheDocument();
  });

  it("hides the phone setting where push isn't available", async () => {
    const { user } = renderPanel({
      listPreferences: async () => [{ type: "NEW_ORDER", enabled: true, pushEnabled: false }],
    });

    await user.click(screen.getByRole("button", { name: "Notification settings" }));

    expect(await screen.findByRole("checkbox", { name: "New orders" })).toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: "New orders on my phone" }),
    ).not.toBeInTheDocument();
  });
});
