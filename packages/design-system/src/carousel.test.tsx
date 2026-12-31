import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "./carousel";

const { carouselApi } = vi.hoisted(() => ({
  carouselApi: {
    canScrollPrev: () => true,
    canScrollNext: () => false,
    scrollPrev: vi.fn(),
    scrollNext: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
  },
}));

vi.mock("embla-carousel-react", () => ({ default: () => [() => {}, carouselApi] }));

const renderCarousel = (orientation?: "horizontal" | "vertical") => {
  const receiveApi = vi.fn();
  render(
    <Carousel aria-label="Looks" setApi={receiveApi} orientation={orientation}>
      <CarouselContent>
        <CarouselItem>First look</CarouselItem>
      </CarouselContent>
      <CarouselPrevious />
      <CarouselNext />
    </Carousel>,
  );
  return receiveApi;
};

describe("Carousel", () => {
  it("turns off the button at the end of the slides", async () => {
    const receiveApi = renderCarousel();

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Previous slide" })).toBeEnabled(),
    );
    expect(screen.getByRole("button", { name: "Next slide" })).toBeDisabled();
    expect(receiveApi).toHaveBeenCalledWith(carouselApi);

    fireEvent.click(screen.getByRole("button", { name: "Previous slide" }));
    expect(carouselApi.scrollPrev).toHaveBeenCalledOnce();
  });

  it("moves with the arrow keys", async () => {
    carouselApi.scrollPrev.mockClear();
    renderCarousel("vertical");
    await act(async () => {});
    const carousel = screen.getByRole("region", { name: "Looks" });

    fireEvent.keyDown(carousel, { key: "ArrowLeft" });
    fireEvent.keyDown(carousel, { key: "ArrowRight" });
    fireEvent.keyDown(carousel, { key: "Tab" });

    expect(carouselApi.scrollPrev).toHaveBeenCalledOnce();
    expect(carouselApi.scrollNext).toHaveBeenCalledOnce();
  });

  it("explains the mistake when a slide is used outside a carousel", () => {
    expect(() => render(<CarouselItem>Look</CarouselItem>)).toThrow(
      "useCarousel must be used within a <Carousel />",
    );
  });
});
