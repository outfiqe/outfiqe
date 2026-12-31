import type { BadgeLayer } from "@outfiqe/types";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AchievementBadgeIcon } from "./achievement-badge-icon";

const LAYER_BOX = { x: 0, y: 0, width: 100, height: 100 };

const BACKGROUND_LAYER: BadgeLayer = {
  ...LAYER_BOX,
  id: "background",
  type: "background",
  shape: "circle",
  fill: "#ff0000",
  borderColor: "#000000",
  borderWidth: 2,
};

const STUDIO_LAYERS: BadgeLayer[] = [
  BACKGROUND_LAYER,
  { ...LAYER_BOX, id: "icon", type: "icon", glyph: "★", fontSize: 40 },
  {
    ...LAYER_BOX,
    id: "text",
    type: "text",
    content: "TOP",
    color: "#ffffff",
    fontSize: 20,
    fontWeight: "bold",
  },
  { ...LAYER_BOX, id: "image", type: "image", url: "/badge.png", fit: "cover", radius: 50 },
];

describe("AchievementBadgeIcon", () => {
  it("hides the design of a locked badge", () => {
    const { container } = render(
      <AchievementBadgeIcon
        icon="🔥"
        designConfig={{ shape: "circle", primaryColor: "#ff0000" }}
        rarity="EPIC"
        isLocked
      />,
    );

    expect(screen.queryByText("🔥")).not.toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass("grayscale");
  });

  it("shows the icon with the shimmer of its rarity", () => {
    const { container } = render(
      <AchievementBadgeIcon
        icon="🔥"
        designConfig={{ shape: "star", primaryColor: "#ff0000" }}
        rarity="EPIC"
        isLocked={false}
      />,
    );

    expect(screen.getByText("🔥")).toBeInTheDocument();
    expect(container.querySelectorAll(".animate-badge-shimmer")).toHaveLength(2);
  });

  it("shows an uploaded image in place of the icon", () => {
    const { container } = render(
      <AchievementBadgeIcon
        icon="🔥"
        designConfig={{ shape: "circle", primaryColor: "#ff0000", imageUrl: "/badge.png" }}
        rarity="COMMON"
        isLocked={false}
      />,
    );

    expect(screen.queryByText("🔥")).not.toBeInTheDocument();
    expect(container.innerHTML).toContain("/badge.png");
  });

  it("draws every layer of a studio badge", () => {
    const { container } = render(
      <AchievementBadgeIcon
        icon="🔥"
        designConfig={{ version: 2, layers: STUDIO_LAYERS, animation: "shimmer" }}
        rarity="COMMON"
        isLocked={false}
      />,
    );

    expect(screen.getByText("★")).toBeInTheDocument();
    expect(screen.getByText("TOP")).toHaveClass("font-bold");
    expect(container.innerHTML).toContain("/badge.png");
  });

  it("draws a studio badge without a background", () => {
    const { container } = render(
      <AchievementBadgeIcon
        icon="🔥"
        designConfig={{ version: 2, layers: [], animation: "shimmer" }}
        rarity="COMMON"
        isLocked={false}
      />,
    );

    expect(container.querySelectorAll(".animate-badge-shimmer")).toHaveLength(2);
  });
});
