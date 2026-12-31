import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ALL_AUDIENCES } from "@/shared/components/AudienceFilter";

import { AudienceHangTags } from "./AudienceHangTags";

describe("AudienceHangTags", () => {
  it("hangs one tag per choice, All first, and marks the current one", () => {
    render(<AudienceHangTags value={ALL_AUDIENCES} onChange={vi.fn()} />);

    expect(screen.getByRole("group", { name: "Show clothing for" })).toBeInTheDocument();
    expect(screen.getAllByRole("button").map(({ textContent }) => textContent)).toEqual([
      "All",
      "Women",
      "Men",
      "Unisex",
    ]);
    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Men" })).toHaveAttribute("aria-pressed", "false");
  });

  it("reports the tag that was picked", async () => {
    const chooseAudience = vi.fn();
    render(<AudienceHangTags value="WOMEN" onChange={chooseAudience} />);

    await userEvent.click(screen.getByRole("button", { name: "Unisex" }));
    await userEvent.click(screen.getByRole("button", { name: "All" }));

    expect(chooseAudience.mock.calls).toEqual([["UNISEX"], ["ALL"]]);
  });

  it("does nothing when the current tag is pressed again", async () => {
    const chooseAudience = vi.fn();
    render(<AudienceHangTags value="WOMEN" onChange={chooseAudience} />);

    await userEvent.click(screen.getByRole("button", { name: "Women" }));

    expect(chooseAudience).not.toHaveBeenCalled();
  });
});
