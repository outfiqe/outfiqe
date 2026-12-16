import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mswServer } from "@test/integration/msw/server";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import type { BankAccount, OwnerTypeValue } from "../api/bankAccountSchemas";
import { BankAccountCard } from "./BankAccountCard";

const EMAILED_CODE = "246810";
const ACCOUNT_ID = "account-2";

const nonDefaultAccount: BankAccount = {
  id: ACCOUNT_ID,
  bankId: "bank-1",
  bankName: "Nepal Bank",
  accountName: "Brand Account",
  accountNumberLast4: "5678",
  branchName: "Kathmandu",
  qrCodeImageUrl: null,
  isDefault: false,
  isVerified: true,
};

const renderCard = (ownerType: OwnerTypeValue) => {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <BankAccountCard ownerType={ownerType} bankAccount={nonDefaultAccount} />
    </QueryClientProvider>,
  );
};

const confirmButton = () =>
  within(screen.getByRole("dialog")).getByRole("button", { name: "Set as default" });

const codeSentResponse = () =>
  HttpResponse.json({ success: true, message: "We've emailed you a code.", data: null });

describe("BankAccountCard making an account the default", () => {
  it("asks a brand for the emailed code first, then sends it with the change", async () => {
    let submittedBody: unknown = null;
    mswServer.use(
      http.post("/api/brand-bank-accounts/confirmation-code", codeSentResponse),
      http.patch(`/api/brand-bank-accounts/${ACCOUNT_ID}/default`, async ({ request }) => {
        submittedBody = await request.json();
        return HttpResponse.json({
          success: true,
          message: "Default bank account updated.",
          data: null,
        });
      }),
    );
    const user = userEvent.setup();
    renderCard("BUSINESS");

    await user.click(screen.getByRole("button", { name: "Set as default" }));
    await user.type(await screen.findByLabelText("6-digit code"), EMAILED_CODE);
    expect(submittedBody).toBeNull();
    await user.click(confirmButton());

    await waitFor(() => expect(submittedBody).toEqual({ code: EMAILED_CODE }));
    await waitFor(() => expect(screen.queryByLabelText("6-digit code")).not.toBeInTheDocument());
  });

  it("keeps the code dialog open with the server's message when the code is wrong", async () => {
    mswServer.use(
      http.post("/api/brand-bank-accounts/confirmation-code", codeSentResponse),
      http.patch(`/api/brand-bank-accounts/${ACCOUNT_ID}/default`, () =>
        HttpResponse.json(
          {
            success: false,
            message:
              "That code is incorrect or has expired. Check your email or ask for a new code.",
            code: "BANK_DETAILS_CODE_INVALID",
          },
          { status: 400 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderCard("BUSINESS");

    await user.click(screen.getByRole("button", { name: "Set as default" }));
    await user.type(await screen.findByLabelText("6-digit code"), "000000");
    await user.click(confirmButton());

    expect(await screen.findByText(/That code is incorrect or has expired/)).toBeInTheDocument();
    expect(screen.getByLabelText("6-digit code")).toBeInTheDocument();
  });

  it("does not ask a creator for a code", async () => {
    let requestedCode = false;
    mswServer.use(
      http.post("/api/brand-bank-accounts/confirmation-code", () => {
        requestedCode = true;
        return codeSentResponse();
      }),
      http.patch(`/api/bank-accounts/${ACCOUNT_ID}/default`, () =>
        HttpResponse.json({ success: true, message: "Default bank account updated.", data: null }),
      ),
    );
    const user = userEvent.setup();
    renderCard("CREATOR");

    await user.click(screen.getByRole("button", { name: "Set as default" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Set as default" })).toBeEnabled(),
    );
    expect(requestedCode).toBe(false);
    expect(screen.queryByLabelText("6-digit code")).not.toBeInTheDocument();
  });
});
