import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { buildNotification } from "../testing/notificationFixtures";
import { formatNotificationTimestamp } from "./formatNotificationTimestamp";
import { NotificationRow } from "./NotificationRow";

const buildActor = (name: string, avatarUrl: string | null = null) => ({
  id: name,
  name,
  handle: name.toLowerCase(),
  avatarUrl,
});

const NOW = new Date("2026-09-08T10:00:00.000Z");

describe("NotificationRow", () => {
  it("shows the initials of the person and marks the row as unread", () => {
    render(
      <NotificationRow
        notification={buildNotification({
          type: "LOOK_COMMENTED",
          metadata: { actor: buildActor("Sita") },
        })}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByRole("button")).toHaveAttribute("aria-current", "true");
    expect(screen.getByText("Sita chimed on your drop")).toBeInTheDocument();
    expect(screen.getByText("S")).toBeInTheDocument();
  });

  it("stacks at most three people", () => {
    render(
      <NotificationRow
        notification={buildNotification({
          type: "LOOK_LIKED",
          actorCount: 4,
          metadata: {
            recentActors: ["Asha", "Bipin", "Chandra", "Deepa"].map((n) => buildActor(n)),
          },
        })}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByText("C")).toBeInTheDocument();
    expect(screen.queryByText("D")).not.toBeInTheDocument();
  });

  it("shows the person's photo and the look instead of initials", () => {
    const { container } = render(
      <NotificationRow
        notification={buildNotification({
          type: "LOOK_COMMENTED",
          isRead: true,
          metadata: { actor: buildActor("Sita", "/sita.jpg"), lookImageUrl: "/look.jpg" },
        })}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.queryByText("S")).not.toBeInTheDocument();
    expect(container.innerHTML).toContain("/sita.jpg");
    expect(container.innerHTML).toContain("/look.jpg");
    expect(screen.getByRole("button")).not.toHaveAttribute("aria-current");
  });
});

describe("formatNotificationTimestamp", () => {
  it.each([
    ["2026-09-08T09:59:30.000Z", "now"],
    ["2026-09-08T09:59:00.000Z", "1m"],
    ["2026-09-08T09:00:00.000Z", "1h"],
    ["2026-09-07T10:00:01.000Z", "23h"],
  ])("shortens %s to %s", (isoDate, expectedLabel) => {
    expect(formatNotificationTimestamp(isoDate, NOW)).toBe(expectedLabel);
  });

  it("shows the date after a full day", () => {
    expect(formatNotificationTimestamp("2026-09-01T10:00:00.000Z", NOW)).toMatch(/Sep/);
  });
});
