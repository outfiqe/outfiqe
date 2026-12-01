import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { RefundDetailsActionBanner } from "./RefundDetailsActionBanner";

const REFUND_AWAITING_DETAILS = 1050;

describe("RefundDetailsActionBanner", () => {
  it("asks for refund details on an amber surface that stays readable in dark mode", () => {
    render(<RefundDetailsActionBanner amountAwaitingDetails={REFUND_AWAITING_DETAILS} />);

    const banner = screen.getByRole("region", { name: "Refund details needed" });
    expect(banner).toHaveClass("bg-amber-50", "dark:bg-amber-950/40");
    expect(banner).toHaveTextContent("Tell us where to send your Rs. 1,050 refund");
    expect(screen.getByRole("button", { name: "Add refund details" })).toBeInTheDocument();
  });
});
