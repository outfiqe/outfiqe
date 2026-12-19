import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ApplyAsCreatorButton } from "./ApplyAsCreatorButton";

describe("ApplyAsCreatorButton", () => {
  it("links to the muse application page", () => {
    render(<ApplyAsCreatorButton />);

    expect(screen.getByRole("link", { name: "Apply to become a muse" })).toHaveAttribute(
      "href",
      "/muse/apply",
    );
  });

  it("can carry a different label for the same destination", () => {
    render(<ApplyAsCreatorButton label="View application" variant="outline" />);

    expect(screen.getByRole("link", { name: "View application" })).toHaveAttribute(
      "href",
      "/muse/apply",
    );
  });
});
