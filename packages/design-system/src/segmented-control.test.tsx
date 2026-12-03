import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SegmentedControl } from "./segmented-control";

const OPTIONS = [
  { value: "SOCIAL" as const, label: "Social profile" },
  { value: "PHOTOS" as const, label: "Outfit photos" },
];

describe("SegmentedControl", () => {
  it("groups the choices under a visible legend and marks the chosen one", () => {
    render(
      <SegmentedControl legend="Apply with" options={OPTIONS} value="SOCIAL" onChange={vi.fn()} />,
    );

    expect(screen.getByRole("group", { name: "Apply with" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Social profile" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Outfit photos" })).not.toBeChecked();
  });

  it("reports a new choice", () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl legend="Apply with" options={OPTIONS} value="SOCIAL" onChange={onChange} />,
    );

    fireEvent.click(screen.getByRole("radio", { name: "Outfit photos" }));

    expect(onChange).toHaveBeenCalledWith("PHOTOS");
  });

  it("can be switched off as a whole", () => {
    render(
      <SegmentedControl
        legend="Apply with"
        options={OPTIONS}
        value="SOCIAL"
        onChange={vi.fn()}
        disabled
      />,
    );

    expect(screen.getByRole("radio", { name: "Outfit photos" })).toBeDisabled();
  });
});
