import { mswServer } from "@test/integration/msw/server";
import { createQueryClientWrapper } from "@test/integration/queryClientWrapper";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AccountClosureSection } from "./AccountClosureSection";

const { replaceMock, logoutMock } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  logoutMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: replaceMock }) }));
vi.mock("@/features/auth", () => ({
  useAuth: () => ({ state: { user: { id: "user-1" } }, isAuthenticated: true, logout: logoutMock }),
}));

const pendingRequest = {
  id: "request-1",
  status: "PENDING",
  source: "SELF_SERVICE",
  reason: null,
  confirmationCode: "code-123",
  requestedAt: "2026-01-02T00:00:00.000Z",
  resolvedAt: null,
};

const envelope = (data: unknown) => HttpResponse.json({ success: true, message: "Done.", data });

type SmallBalance = { amount: number; minimumWithdrawal: number; canForfeit: boolean };

const SIX_DIGIT_CODE = "123456";

const useClosureOptions = (
  isImmediate: boolean,
  requiresPassword = false,
  smallBalance: SmallBalance | null = null,
) =>
  mswServer.use(
    http.get("/api/account/closure-options", () =>
      envelope({
        closureRoute: isImmediate ? "IMMEDIATE" : "STAFF_REVIEW",
        requiresPassword,
        smallBalance,
      }),
    ),
  );

const renderSection = () =>
  render(<AccountClosureSection />, { wrapper: createQueryClientWrapper() });

const enterEmailedCode = async (confirmName: string, code = SIX_DIGIT_CODE) => {
  await userEvent.type(await screen.findByLabelText("6-digit code"), code);
  await userEvent.click(screen.getByRole("button", { name: confirmName }));
};

const confirmImmediateClosure = async () => {
  await userEvent.click(await screen.findByRole("button", { name: "Close my account" }));
  await enterEmailedCode("Close account");
};

beforeEach(() => {
  replaceMock.mockReset();
  logoutMock.mockReset();
  mswServer.use(http.post("/api/account/closure-code", () => envelope(null)));
});

describe("AccountClosureSection", () => {
  it("explains the consequences, closes the account and signs the person out", async () => {
    useClosureOptions(true);
    mswServer.use(
      http.get("/api/account/closure-request", () => envelope(null)),
      http.post("/api/account/closure-request", () =>
        envelope({ ...pendingRequest, status: "COMPLETED" }),
      ),
    );
    renderSection();

    await userEvent.click(await screen.findByRole("button", { name: "Close my account" }));
    expect(await screen.findByText("After that the closure is permanent.")).toBeInTheDocument();
    expect(screen.getByText("You cannot register again with the same email.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("6-digit code"), SIX_DIGIT_CODE);
    await userEvent.click(screen.getByRole("button", { name: "Close account" }));

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith("/account-closed"));
    expect(logoutMock).toHaveBeenCalled();
  });

  it("shows the explanation before the close button", async () => {
    useClosureOptions(true);
    mswServer.use(http.get("/api/account/closure-request", () => envelope(null)));
    renderSection();

    const openButton = await screen.findByRole("button", { name: "Close my account" });
    const explanationHeading = screen.getByRole("heading", {
      name: "Before you close your account",
    });
    expect(
      explanationHeading.compareDocumentPosition(openButton) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("asks for the password, emails a code with it, then sends the code with the request", async () => {
    useClosureOptions(true, true);
    let codeRequestBody: unknown = null;
    let closureRequestBody: unknown = null;
    mswServer.use(
      http.get("/api/account/closure-request", () => envelope(null)),
      http.post("/api/account/closure-code", async ({ request }) => {
        codeRequestBody = await request.json();
        return envelope(null);
      }),
      http.post("/api/account/closure-request", async ({ request }) => {
        closureRequestBody = await request.json();
        return envelope({ ...pendingRequest, status: "COMPLETED" });
      }),
    );
    renderSection();

    const openButton = await screen.findByRole("button", { name: "Close my account" });
    expect(openButton).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Current password"), "my-passphrase");
    await userEvent.click(openButton);
    await enterEmailedCode("Close account");

    await waitFor(() => expect(closureRequestBody).toEqual({ code: SIX_DIGIT_CODE }));
    expect(codeRequestBody).toEqual({ password: "my-passphrase" });
  });

  it("does not ask for a code when the password is refused", async () => {
    useClosureOptions(true, true);
    mswServer.use(
      http.get("/api/account/closure-request", () => envelope(null)),
      http.post("/api/account/closure-code", () =>
        HttpResponse.json(
          {
            success: false,
            code: "INVALID_CURRENT_PASSWORD",
            message: "Your current password is incorrect.",
          },
          { status: 403 },
        ),
      ),
    );
    renderSection();

    await userEvent.type(await screen.findByLabelText("Current password"), "wrong");
    await userEvent.click(screen.getByRole("button", { name: "Close my account" }));

    expect(await screen.findByText("Your current password is incorrect.")).toBeInTheDocument();
    expect(screen.queryByLabelText("6-digit code")).not.toBeInTheDocument();
  });

  it("keeps the code step open and shows the error when the code is wrong", async () => {
    useClosureOptions(true);
    mswServer.use(
      http.get("/api/account/closure-request", () => envelope(null)),
      http.post("/api/account/closure-request", () =>
        HttpResponse.json(
          {
            success: false,
            code: "CLOSURE_CODE_INVALID",
            message: "That code is incorrect or has expired.",
          },
          { status: 400 },
        ),
      ),
    );
    renderSection();

    await confirmImmediateClosure();

    expect(await screen.findByText("That code is incorrect or has expired.")).toBeInTheDocument();
    expect(screen.getByLabelText("6-digit code")).toBeInTheDocument();
    expect(logoutMock).not.toHaveBeenCalled();
  });

  it("only lets the confirm button through once six digits are typed", async () => {
    useClosureOptions(true);
    mswServer.use(http.get("/api/account/closure-request", () => envelope(null)));
    renderSection();

    await userEvent.click(await screen.findByRole("button", { name: "Close my account" }));
    const codeInput = await screen.findByLabelText("6-digit code");
    await userEvent.type(codeInput, "12ab34");

    expect(codeInput).toHaveValue("1234");
    expect(screen.getByRole("button", { name: "Close account" })).toBeDisabled();
  });

  it("makes the person wait before asking for another code", async () => {
    useClosureOptions(true);
    mswServer.use(http.get("/api/account/closure-request", () => envelope(null)));
    renderSection();

    await userEvent.click(await screen.findByRole("button", { name: "Close my account" }));

    const resendButton = await screen.findByRole("button", { name: /Send a new code in \d+s/ });
    expect(resendButton).toBeDisabled();
  });

  it("lists in plain language what still has to be settled", async () => {
    useClosureOptions(true);
    mswServer.use(
      http.get("/api/account/closure-request", () => envelope(null)),
      http.post("/api/account/closure-request", () =>
        HttpResponse.json(
          {
            success: false,
            code: "CLOSURE_BLOCKED",
            message: "Your account can't be closed yet.",
            details: { reasons: ["OPEN_ORDERS", "RECENT_DELIVERIES"] },
          },
          { status: 409 },
        ),
      ),
    );
    renderSection();

    await confirmImmediateClosure();

    expect(
      await screen.findByText("You have orders that haven't been delivered or cancelled yet."),
    ).toBeInTheDocument();
    expect(screen.getByText(/An order reached you in the last/)).toBeInTheDocument();
    expect(logoutMock).not.toHaveBeenCalled();
  });

  it("sends a closure request after confirmation and shows its code", async () => {
    useClosureOptions(false);
    let currentRequest: typeof pendingRequest | null = null;
    mswServer.use(
      http.get("/api/account/closure-request", () => envelope(currentRequest)),
      http.post("/api/account/closure-request", () => {
        currentRequest = pendingRequest;
        return envelope(currentRequest);
      }),
    );
    renderSection();

    await userEvent.click(await screen.findByRole("button", { name: "Request account closure" }));
    await enterEmailedCode("Send request");

    expect(await screen.findByText("code-123")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel my request" })).toBeInTheDocument();
    expect(logoutMock).not.toHaveBeenCalled();
  });

  it("explains the small-balance payout and files a staff-reviewed request by default", async () => {
    useClosureOptions(false, true, { amount: 250, minimumWithdrawal: 500, canForfeit: true });
    let submittedBody: unknown = null;
    mswServer.use(
      http.get("/api/account/closure-request", () => envelope(null)),
      http.post("/api/account/closure-request", async ({ request }) => {
        submittedBody = await request.json();
        return envelope(pendingRequest);
      }),
    );
    renderSection();

    expect(await screen.findByText(/You have Rs\. 250 left/)).toBeInTheDocument();
    expect(screen.getByText(/below the minimum withdrawal/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Current password"), "my-passphrase");
    await userEvent.click(screen.getByRole("button", { name: "Request account closure" }));
    await enterEmailedCode("Send request");

    await waitFor(() => expect(submittedBody).toEqual({ code: SIX_DIGIT_CODE }));
  });

  it("closes at once and sends the opt-in when the holder gives up a small balance", async () => {
    useClosureOptions(false, false, { amount: 250, minimumWithdrawal: 500, canForfeit: true });
    let submittedBody: unknown = null;
    mswServer.use(
      http.get("/api/account/closure-request", () => envelope(null)),
      http.post("/api/account/closure-request", async ({ request }) => {
        submittedBody = await request.json();
        return envelope({ ...pendingRequest, status: "COMPLETED" });
      }),
    );
    renderSection();

    const forfeitCheckbox = await screen.findByRole("checkbox", {
      name: "I give up my balance of Rs. 250 (below the Rs. 500 withdrawal minimum)",
    });
    expect(screen.getByText(/can't be recovered/)).toBeInTheDocument();
    await userEvent.click(forfeitCheckbox);
    expect(screen.queryByText(/You have Rs\. 250 left/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Close my account" }));
    await enterEmailedCode("Close account");

    await waitFor(() =>
      expect(submittedBody).toEqual({ code: SIX_DIGIT_CODE, forfeitSmallBalance: true }),
    );
    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith("/account-closed"));
  });

  it("does not offer to give up a balance that cannot be forfeited", async () => {
    useClosureOptions(false, false, { amount: 250, minimumWithdrawal: 500, canForfeit: false });
    mswServer.use(http.get("/api/account/closure-request", () => envelope(null)));
    renderSection();

    expect(await screen.findByText(/You have Rs\. 250 left/)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("mentions the payout on the pending request of a small balance", async () => {
    useClosureOptions(false, false, { amount: 250, minimumWithdrawal: 500, canForfeit: true });
    mswServer.use(http.get("/api/account/closure-request", () => envelope(pendingRequest)));
    renderSection();

    expect(await screen.findByText(/We'll pay the Rs\. 250 you have left/)).toBeInTheDocument();
    expect(screen.getByText(/earnings from new orders are held/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel my request" })).toBeInTheDocument();
  });

  it("links each money blocker to the page where it is settled", async () => {
    useClosureOptions(true);
    mswServer.use(
      http.get("/api/account/closure-request", () => envelope(null)),
      http.post("/api/account/closure-request", () =>
        HttpResponse.json(
          {
            success: false,
            code: "CLOSURE_BLOCKED",
            message: "Your account can't be closed yet.",
            details: {
              reasons: [
                "EARNINGS_PENDING",
                "WITHDRAWAL_IN_PROGRESS",
                "BALANCE_TO_WITHDRAW",
                "ACTIVE_DELIVERY_TASKS",
                "BANK_ACCOUNT_NEEDED",
              ],
            },
          },
          { status: 409 },
        ),
      ),
    );
    renderSection();

    await confirmImmediateClosure();

    expect(await screen.findByRole("link", { name: "See your earnings" })).toHaveAttribute(
      "href",
      "/earnings",
    );
    expect(screen.getAllByRole("link", { name: "Go to withdrawals" })).toHaveLength(2);
    expect(screen.getByRole("link", { name: "See your deliveries" })).toHaveAttribute(
      "href",
      "/rider",
    );
    expect(screen.getByRole("link", { name: "Add a bank account" })).toHaveAttribute(
      "href",
      "/withdraw",
    );
    expect(screen.getByText(/Add and verify a bank account/)).toBeInTheDocument();
  });

  it("offers a retry when the request cannot be loaded", async () => {
    useClosureOptions(false);
    mswServer.use(
      http.get("/api/account/closure-request", () => new HttpResponse(null, { status: 500 })),
    );
    renderSection();

    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
