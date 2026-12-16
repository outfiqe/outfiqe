import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { EmailedCodeModal } from "./EmailedCodeModal";

const renderModal = (overrides: Partial<Parameters<typeof EmailedCodeModal>[0]> = {}) => {
  const handlers = {
    onCodeChange: vi.fn(),
    onSubmit: vi.fn(),
    onResend: vi.fn(),
    onCancel: vi.fn(),
  };
  render(
    <EmailedCodeModal
      open
      title="Confirm change"
      description="We emailed you a code."
      confirmLabel="Confirm"
      code=""
      errorMessage={null}
      isSubmitting={false}
      isResending={false}
      resendSecondsLeft={0}
      {...handlers}
      {...overrides}
    />,
  );
  return handlers;
};

describe("EmailedCodeModal", () => {
  it("keeps confirm disabled until all six digits are typed", () => {
    renderModal({ code: "12345" });

    expect(screen.getByRole("button", { name: "Confirm" })).toBeDisabled();
  });

  it("lets the person confirm a full code", async () => {
    const { onSubmit } = renderModal({ code: "123456" });

    await userEvent.setup().click(screen.getByRole("button", { name: "Confirm" }));

    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("ignores characters that are not digits", async () => {
    const { onCodeChange } = renderModal();

    await userEvent.setup().type(screen.getByLabelText("6-digit code"), "a");

    expect(onCodeChange).toHaveBeenLastCalledWith("");
  });

  it("shows the error against the code field", () => {
    renderModal({ errorMessage: "That code is incorrect." });

    expect(screen.getByText("That code is incorrect.")).toBeInTheDocument();
    expect(screen.getByLabelText("6-digit code")).toHaveAttribute("aria-invalid", "true");
  });

  it("disables resend with a countdown", () => {
    const waiting = renderModal({ resendSecondsLeft: 30 });
    expect(screen.getByRole("button", { name: "Send a new code in 30s" })).toBeDisabled();
    expect(waiting.onResend).not.toHaveBeenCalled();
  });

  it("asks for a new code once the wait is over", async () => {
    const { onResend } = renderModal();

    await userEvent.setup().click(screen.getByRole("button", { name: "Send a new code" }));

    expect(onResend).toHaveBeenCalledOnce();
  });

  it("styles the confirm button as destructive only when asked", () => {
    renderModal({ isDestructive: true });

    expect(screen.getByRole("button", { name: "Confirm" })).toHaveClass("bg-destructive");
  });
});
