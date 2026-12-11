import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AccountClosedNotice } from "./AccountClosedNotice";

describe("AccountClosedNotice", () => {
  it("points to the reopen email and says how long it works", () => {
    render(<AccountClosedNotice />);

    expect(screen.getByRole("heading", { name: "Your account is closed" })).toBeInTheDocument();
    expect(screen.getByText(/button works for 7 days/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the shop" })).toHaveAttribute("href", "/");
  });
});
