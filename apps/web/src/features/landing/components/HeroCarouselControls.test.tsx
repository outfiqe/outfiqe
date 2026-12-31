import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { HeroCarouselControls } from "./HeroCarouselControls";

const renderControls = (isPlaying: boolean) => {
  const handlers = { onToggleAutoplay: vi.fn(), onShowPrevious: vi.fn(), onShowNext: vi.fn() };
  render(
    <HeroCarouselControls selectedIndex={0} slideCount={3} isPlaying={isPlaying} {...handlers} />,
  );
  return handlers;
};

describe("HeroCarouselControls", () => {
  it("shows which slide is open", () => {
    renderControls(true);

    expect(screen.getByText("01")).toBeInTheDocument();
    expect(screen.getByText(/03/)).toBeInTheDocument();
  });

  it("moves between slides", async () => {
    const { onShowPrevious, onShowNext } = renderControls(true);

    await userEvent.click(screen.getByRole("button", { name: "Next slide" }));
    await userEvent.click(screen.getByRole("button", { name: "Previous slide" }));

    expect(onShowNext).toHaveBeenCalledOnce();
    expect(onShowPrevious).toHaveBeenCalledOnce();
  });

  it("pauses a playing slideshow", async () => {
    const { onToggleAutoplay } = renderControls(true);

    await userEvent.click(screen.getByRole("button", { name: "Pause slideshow" }));

    expect(onToggleAutoplay).toHaveBeenCalledOnce();
  });

  it("offers to play a paused slideshow", () => {
    renderControls(false);

    expect(screen.getByRole("button", { name: "Play slideshow" })).toBeInTheDocument();
  });
});
