import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { brandPlatformComponents } from "./brandPlatformComponents";

const { LinkComponent, ImageComponent } = brandPlatformComponents;

describe("brandPlatformComponents", () => {
  it("links with the app router's link and keeps the accessible name", () => {
    render(
      <LinkComponent href="/products/product-1" aria-label="Open product">
        Linen Shirt
      </LinkComponent>,
    );

    expect(screen.getByRole("link", { name: "Open product" })).toHaveAttribute(
      "href",
      "/products/product-1",
    );
  });

  it("fills its parent and crops to cover it", () => {
    render(<ImageComponent src="https://cdn.test/shirt.jpg" alt="Linen Shirt" sizes="56px" />);

    const image = screen.getByRole("img", { name: "Linen Shirt" });

    expect(image).toHaveClass("object-cover");
    expect(image).toHaveAttribute("sizes", "56px");
    expect(image.style.position).toBe("absolute");
  });
});
