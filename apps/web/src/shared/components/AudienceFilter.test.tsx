import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ALL_AUDIENCES, AudienceFilter } from "./AudienceFilter";

describe("AudienceFilter", () => {
  it("offers All first and marks the current choice", () => {
    render(<AudienceFilter value={ALL_AUDIENCES} onChange={vi.fn()} />);

    expect(screen.getAllByRole("button").map(({ textContent }) => textContent)).toEqual([
      "All",
      "Women",
      "Men",
      "Unisex",
    ]);
    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Men" })).toHaveAttribute("aria-pressed", "false");
  });

  it("reports the chosen audience and the way back to All", async () => {
    const chooseAudience = vi.fn();
    render(<AudienceFilter value="WOMEN" onChange={chooseAudience} />);

    await userEvent.click(screen.getByRole("button", { name: "Unisex" }));
    await userEvent.click(screen.getByRole("button", { name: "All" }));

    expect(chooseAudience.mock.calls).toEqual([["UNISEX"], ["ALL"]]);
  });

  it("does nothing when the current choice is pressed again", async () => {
    const chooseAudience = vi.fn();
    render(<AudienceFilter value="WOMEN" onChange={chooseAudience} />);

    await userEvent.click(screen.getByRole("button", { name: "Women" }));

    expect(chooseAudience).not.toHaveBeenCalled();
  });
});
