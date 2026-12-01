import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { OrderCancellationNotice } from "./OrderCancellationNotice";

const cancelledNotice = {
  headline: "This order was cancelled.",
  reasonSentence: "Outfiqe cancelled it for you.",
  moneySentence: "Rs. 1,050 is coming back to you.",
};

describe("OrderCancellationNotice", () => {
  it("uses the amber surface with a dark-mode shade when the shopper needs to act", () => {
    render(<OrderCancellationNotice notice={{ ...cancelledNotice, isActionNeeded: true }} />);

    const notice = screen.getByRole("region", { name: "Cancellation details" });
    expect(notice).toHaveClass("bg-amber-50", "dark:bg-amber-950/40");
  });

  it("uses the muted surface when nothing is needed from the shopper", () => {
    render(<OrderCancellationNotice notice={{ ...cancelledNotice, isActionNeeded: false }} />);

    const notice = screen.getByRole("region", { name: "Cancellation details" });
    expect(notice).toHaveClass("bg-muted/40");
    expect(notice).not.toHaveClass("bg-amber-50");
  });
});
