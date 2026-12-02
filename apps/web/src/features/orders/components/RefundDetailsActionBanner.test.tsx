import { createQueryClientWrapper } from "@test/integration/queryClientWrapper";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { MyRefundDestination } from "../api/refundSchemas";
import { RefundDetailsActionBanner } from "./RefundDetailsActionBanner";

vi.mock("@/features/nepal-banks", () => ({
  useNepalBanks: () => ({ data: [] }),
}));

const ORDER_ID = "order-1";
const REFUND_AWAITING_DETAILS = 1050;

const awaitingDetails: MyRefundDestination = {
  amountAwaitingDetails: REFUND_AWAITING_DETAILS,
  canEdit: true,
  destination: null,
  suggestedKind: "ESEWA",
  suggestedAccountName: "Asha Shrestha",
};

const renderBanner = () =>
  render(<RefundDetailsActionBanner orderId={ORDER_ID} refundDestination={awaitingDetails} />, {
    wrapper: createQueryClientWrapper(),
  });

describe("RefundDetailsActionBanner", () => {
  it("asks for refund details on an amber surface that stays readable in dark mode", () => {
    renderBanner();

    const banner = screen.getByRole("region", { name: "Refund details needed" });
    expect(banner).toHaveClass("bg-amber-50", "dark:bg-amber-950/40");
    expect(banner).toHaveTextContent("Tell us where to send your Rs. 1,050 refund");
    expect(screen.getByRole("button", { name: "Add refund details" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens the refund form in a dialog from the button", async () => {
    const user = userEvent.setup();
    renderBanner();

    await user.click(screen.getByRole("button", { name: "Add refund details" }));

    const dialog = screen.getByRole("dialog", {
      name: "Where should we send your Rs. 1,050 refund?",
    });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByLabelText("Account holder name")).toBeInTheDocument();
  });
});
