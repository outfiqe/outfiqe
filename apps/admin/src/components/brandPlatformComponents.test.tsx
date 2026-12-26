import { renderWithRouter } from "@test/renderWithRouter";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { brandPlatformComponents } from "./brandPlatformComponents";

const { LinkComponent, ImageComponent } = brandPlatformComponents;

describe("brandPlatformComponents", () => {
  it("keeps in-app links in the same tab and opens main site links in a new one", async () => {
    renderWithRouter(
      <>
        <LinkComponent href="/brand/products/p-1">Linen shirt</LinkComponent>
        <LinkComponent href="https://outfiqe.com/creator/asha">Asha</LinkComponent>
      </>,
    );

    const inAppLink = await screen.findByRole("link", { name: "Linen shirt" });
    expect(inAppLink).toHaveAttribute("href", "/brand/products/p-1");
    expect(inAppLink).not.toHaveAttribute("target");
    const mainSiteLink = screen.getByRole("link", { name: "Asha" });
    expect(mainSiteLink).toHaveAttribute("href", "https://outfiqe.com/creator/asha");
    expect(mainSiteLink).toHaveAttribute("target", "_blank");
    expect(mainSiteLink).toHaveAttribute("rel", "noreferrer");
  });

  it("fills the parent box with a lazy image", async () => {
    renderWithRouter(<ImageComponent src="https://img.test/a.jpg" alt="Shirt" sizes="56px" />);

    const image = await screen.findByRole("img", { name: "Shirt" });
    expect(image).toHaveAttribute("loading", "lazy");
    expect(image).toHaveClass("absolute", "size-full", "object-cover");
  });
});
