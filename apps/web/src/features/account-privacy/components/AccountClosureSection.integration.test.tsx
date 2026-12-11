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

const SAVINGS_ACCOUNT = {
  id: "account-1",
  bankName: "Nabil Bank",
  accountNumberLast4: "4321",
  isDefault: true,
};
const SECOND_ACCOUNT = {
  id: "account-2",
  bankName: "Global IME Bank",
  accountNumberLast4: "8765",
  isDefault: false,
};

const useClosureOptions = (
  isImmediate: boolean,
  requiresPassword = false,
  {
    isMoneyOwed = false,
    payoutAccounts = [],
  }: { isMoneyOwed?: boolean; payoutAccounts?: unknown[] } = {},
) =>
  mswServer.use(
    http.get("/api/account/closure-options", () =>
      envelope({ isImmediate, requiresPassword, isMoneyOwed, payoutAccounts }),
    ),
  );

const renderSection = () =>
  render(<AccountClosureSection />, { wrapper: createQueryClientWrapper() });

const confirmImmediateClosure = async () => {
  await userEvent.click(await screen.findByRole("button", { name: "Close my account" }));
  await userEvent.click(screen.getByRole("button", { name: "Close account" }));
};

beforeEach(() => {
  replaceMock.mockReset();
  logoutMock.mockReset();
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
    expect(screen.getByText("After that the closure is permanent.")).toBeInTheDocument();
    expect(screen.getByText("You cannot register again with the same email.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Close account" }));

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith("/account-closed"));
    expect(logoutMock).toHaveBeenCalled();
  });

  it("shows the explanation before the close button, with the payout note only when owed", async () => {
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
    expect(screen.queryByText(/We will email you about the payout/)).not.toBeInTheDocument();
  });

  it("includes the payout note in the explanation when money is owed", async () => {
    useClosureOptions(true, false, { isMoneyOwed: true, payoutAccounts: [SAVINGS_ACCOUNT] });
    mswServer.use(http.get("/api/account/closure-request", () => envelope(null)));
    renderSection();

    expect(await screen.findByText(/We will email you about the payout/)).toBeInTheDocument();
  });

  it("asks for the current password and sends it with the request", async () => {
    useClosureOptions(true, true);
    let submittedBody: unknown = null;
    mswServer.use(
      http.get("/api/account/closure-request", () => envelope(null)),
      http.post("/api/account/closure-request", async ({ request }) => {
        submittedBody = await request.json();
        return envelope({ ...pendingRequest, status: "COMPLETED" });
      }),
    );
    renderSection();

    const openButton = await screen.findByRole("button", { name: "Close my account" });
    expect(openButton).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Current password"), "my-passphrase");
    await confirmImmediateClosure();

    await waitFor(() => expect(submittedBody).toEqual({ password: "my-passphrase" }));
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
            details: { reasons: ["OPEN_ORDERS", "PAYOUT_ACCOUNT_NEEDED"] },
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
    expect(screen.getByText(/Add a verified bank account in your wallet/)).toBeInTheDocument();
    expect(logoutMock).not.toHaveBeenCalled();
  });

  it("asks which bank account to pay when earnings are owed and sends the choice", async () => {
    useClosureOptions(true, false, {
      isMoneyOwed: true,
      payoutAccounts: [SAVINGS_ACCOUNT, SECOND_ACCOUNT],
    });
    let submittedBody: unknown = null;
    mswServer.use(
      http.get("/api/account/closure-request", () => envelope(null)),
      http.post("/api/account/closure-request", async ({ request }) => {
        submittedBody = await request.json();
        return envelope({ ...pendingRequest, status: "COMPLETED" });
      }),
    );
    renderSection();

    expect(await screen.findByText("Account ending 4321")).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText(/Global IME Bank/));
    await confirmImmediateClosure();

    await waitFor(() => expect(submittedBody).toEqual({ payoutBankAccountId: "account-2" }));
  });

  it("pays the first account by default", async () => {
    useClosureOptions(true, false, { isMoneyOwed: true, payoutAccounts: [SAVINGS_ACCOUNT] });
    let submittedBody: unknown = null;
    mswServer.use(
      http.get("/api/account/closure-request", () => envelope(null)),
      http.post("/api/account/closure-request", async ({ request }) => {
        submittedBody = await request.json();
        return envelope({ ...pendingRequest, status: "COMPLETED" });
      }),
    );
    renderSection();

    await confirmImmediateClosure();

    await waitFor(() => expect(submittedBody).toEqual({ payoutBankAccountId: "account-1" }));
  });

  it("will not start closing while earnings are owed and no bank account is verified", async () => {
    useClosureOptions(true, false, { isMoneyOwed: true, payoutAccounts: [] });
    mswServer.use(http.get("/api/account/closure-request", () => envelope(null)));
    renderSection();

    expect(await screen.findByRole("link", { name: "wallet" })).toHaveAttribute("href", "/wallet");
    expect(screen.getByRole("button", { name: "Close my account" })).toBeDisabled();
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
    await userEvent.click(screen.getByRole("button", { name: "Send request" }));

    expect(await screen.findByText("code-123")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel my request" })).toBeInTheDocument();
    expect(logoutMock).not.toHaveBeenCalled();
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
