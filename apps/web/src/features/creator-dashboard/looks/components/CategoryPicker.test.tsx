import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { CategoryPicker } from "./CategoryPicker";

describe("CategoryPicker", () => {
  it("offers every category with its label", () => {
    render(<CategoryPicker selected={undefined} onSelect={vi.fn()} />);

    const labels = screen.getAllByRole("option").map((option) => option.textContent);
    expect(labels).toEqual([
      "Choose a category",
      "Outfit",
      "Styling idea",
      "Product find",
      "Review",
      "Trend talk",
    ]);
  });

  it("reports the chosen category", async () => {
    const onSelect = vi.fn();
    render(<CategoryPicker selected={undefined} onSelect={onSelect} />);

    await userEvent.setup().selectOptions(screen.getByLabelText("Category"), "Review");

    expect(onSelect).toHaveBeenCalledWith("REVIEW");
  });

  it("shows the selected category", () => {
    render(<CategoryPicker selected="TREND_TALK" onSelect={vi.fn()} />);

    expect(screen.getByLabelText("Category")).toHaveValue("TREND_TALK");
  });

  it("links the error message to the field", () => {
    render(<CategoryPicker selected={undefined} onSelect={vi.fn()} error="Choose a category" />);

    const field = screen.getByLabelText("Category");
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAccessibleDescription("Choose a category");
  });
});
