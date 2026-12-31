import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { HeroSlideTitle } from "./HeroSlideTitle";

const PAGE_HEADING_LEVEL = 1;
const SECONDARY_HEADING_LEVEL = 2;

describe("HeroSlideTitle", () => {
  it("renders the page heading for the first slide", () => {
    render(<HeroSlideTitle title="Effortless Essentials" isPageHeading />);

    expect(
      screen.getByRole("heading", { level: PAGE_HEADING_LEVEL, name: "Effortless Essentials" }),
    ).toBeInTheDocument();
  });

  it("renders a secondary heading for the other slides", () => {
    render(<HeroSlideTitle title="Retro High Street" isPageHeading={false} />);

    expect(
      screen.getByRole("heading", { level: SECONDARY_HEADING_LEVEL, name: "Retro High Street" }),
    ).toBeInTheDocument();
  });

  it("reads a two-line title as separate words", () => {
    render(<HeroSlideTitle title={"Dress\nDifferent."} isPageHeading />);

    expect(screen.getByRole("heading", { name: /^Dress\s+Different\.$/ })).toBeInTheDocument();
  });

  it("darkens only the first line when the photo is bright behind it", () => {
    render(<HeroSlideTitle title={"Dress\nDifferent."} isPageHeading tone="DARK_FIRST_LINE" />);

    expect(screen.getByText("Dress")).toHaveClass("sm:text-neutral-900");
    expect(screen.getByRole("heading")).toHaveClass("text-white");
  });
});
