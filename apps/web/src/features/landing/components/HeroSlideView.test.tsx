import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { publicHeroSlideSchema } from "../api/heroSlideSchemas";
import { HeroSlideView } from "./HeroSlideView";

const MAIN_PHOTO_URL = "https://cdn.outfiqe.test/main.jpg";
const PHONE_PHOTO_URL = "https://cdn.outfiqe.test/phone.jpg";

const SLIDE_FROM_API = {
  id: "slide-1",
  tag: "Featured campaign",
  title: "Dress\nDifferent.",
  description: "New season. New you.",
  imageUrl: MAIN_PHOTO_URL,
  image: null,
  ctaLabel: "Shop the collection",
  ctaHref: "/shop",
};

const renderSlide = (overrides: Record<string, unknown> = {}) =>
  render(
    <HeroSlideView
      slide={publicHeroSlideSchema.parse({ ...SLIDE_FROM_API, ...overrides })}
      isFirstSlide
    />,
  );

const photoOf = (container: HTMLElement) => container.querySelector("img");

describe("HeroSlideView", () => {
  it("shows the slide text and its button", () => {
    renderSlide();

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Dress Different.");
    expect(screen.getByText("New season. New you.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Shop the collection" })).toHaveAttribute(
      "href",
      "/shop",
    );
  });

  it("centres the photo of a slide saved before focus points existed", () => {
    const { container } = renderSlide();

    expect(photoOf(container)).toHaveStyle({ objectPosition: "50% 50%" });
  });

  it("keeps the chosen spot of the photo in view", () => {
    const { container } = renderSlide({ focusX: 62, focusY: 12 });

    expect(photoOf(container)).toHaveStyle({ objectPosition: "62% 12%" });
  });

  it("offers the phone photo to phones only", () => {
    const { container } = renderSlide({
      phoneImage: { url: PHONE_PHOTO_URL, lqip: null, sources: [] },
    });

    const phoneSource = container.querySelector(`source[srcset="${PHONE_PHOTO_URL}"]`);
    expect(phoneSource).toHaveAttribute("media", "(max-width: 639px)");
    expect(photoOf(container)).toHaveAttribute("src", MAIN_PHOTO_URL);
  });

  it("says when a slide is sponsored", () => {
    renderSlide({ isSponsored: true });

    expect(screen.getByText("Sponsored")).toBeInTheDocument();
  });

  it("does not call an ordinary slide sponsored", () => {
    renderSlide();

    expect(screen.queryByText("Sponsored")).not.toBeInTheDocument();
  });
});
