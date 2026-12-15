import { Toaster } from "@outfiqe/design-system";
import { mswServer } from "@test/integration/msw/server";
import { grantOnlyPlatformPermissions } from "@test/platformPermissionsMock";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { AccountClosuresPage } from "./AccountClosuresPage";

const LIST_URL = "http://localhost:3000/api/platform/account-closure-requests";

const closureRequest = {
  id: "request-1",
  status: "PENDING",
  source: "SELF_SERVICE",
  reason: null,
  confirmationCode: "TEST-CODE",
  requestedAt: "2026-12-01T10:00:00.000Z",
  resolvedAt: null,
  reopenedAt: null,
  resolutionNote: null,
  resolvedByName: null,
  balanceOwed: 0,
  hasOpenFinalPayout: false,
  user: {
    id: "user-1",
    name: "Camila",
    email: "camila@outfiqe.test",
    role: "BRAND_OWNER",
    accountStatus: "ACTIVE",
  },
};

const useListHandler = (requests: object[]) =>
  mswServer.use(
    http.get(LIST_URL, () =>
      HttpResponse.json({ success: true, data: { requests, nextCursor: null } }),
    ),
  );

const renderPage = () =>
  renderWithRouter(
    <>
      <AccountClosuresPage />
      <Toaster />
    </>,
    { path: "/compliance/account-closures" },
  );

describe("AccountClosuresPage", () => {
  it("requires a note and explains why a shop owner's account can't be closed yet", async () => {
    let completions = 0;
    useListHandler([closureRequest]);
    mswServer.use(
      http.post(`${LIST_URL}/request-1/complete`, () => {
        completions += 1;
        return HttpResponse.json(
          {
            success: false,
            code: "SHOP_STILL_OPEN",
            message: "Suspend this person's shop before closing the account.",
          },
          { status: 409 },
        );
      }),
    );
    renderPage();

    await userEvent.click(
      await screen.findByRole("button", { name: "Complete closure for Camila" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Close account" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Write a short note to continue.");
    expect(completions).toBe(0);

    await userEvent.type(screen.getByLabelText("Note"), "Checked the request.");
    await userEvent.click(screen.getByRole("button", { name: "Close account" }));

    expect(
      await screen.findByText(/Suspend this person's shop before closing the account\./),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Users" })).toBeInTheDocument();
  });

  it("cancels a request without a note", async () => {
    let cancelBody: unknown;
    useListHandler([closureRequest]);
    mswServer.use(
      http.post(`${LIST_URL}/request-1/cancel`, async ({ request }) => {
        cancelBody = await request.json();
        return HttpResponse.json({ success: true, data: null });
      }),
    );
    renderPage();

    await userEvent.click(
      await screen.findByRole("button", { name: "Cancel request from Camila" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Confirm cancellation" }));

    await waitFor(() => expect(cancelBody).toEqual({}));
  });

  it("shows when the account holder reopened a closed account", async () => {
    useListHandler([
      {
        ...closureRequest,
        status: "REOPENED",
        resolvedAt: "2026-12-02T10:00:00.000Z",
        reopenedAt: "2026-12-03T10:00:00.000Z",
      },
    ]);
    renderPage();

    expect(await screen.findByText(/Reopened by the account holder/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Complete closure for Camila" }),
    ).not.toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    useListHandler([]);
    renderPage();

    expect(await screen.findByText("No closure requests here.")).toBeInTheDocument();
  });

  it("hides the actions without the manage permission", async () => {
    grantOnlyPlatformPermissions("platform:compliance:read");
    useListHandler([closureRequest]);
    renderPage();

    expect(await screen.findByText("camila@outfiqe.test")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Complete closure for Camila" }),
    ).not.toBeInTheDocument();
  });

  it("shows the balance owed and sends it to the finance queue after confirmation", async () => {
    let payouts = 0;
    useListHandler([{ ...closureRequest, balanceOwed: 250 }]);
    mswServer.use(
      http.post(`${LIST_URL}/request-1/final-payout`, () => {
        payouts += 1;
        return HttpResponse.json({ success: true, data: null });
      }),
    );
    renderPage();

    expect(await screen.findByText("Balance owed: Rs. 250")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Pay out balance for Camila" }));
    expect(screen.getByText(/Rs\. 250 goes to the finance queue/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Pay out balance" }));

    await waitFor(() => expect(payouts).toBe(1));
  });

  it("shows the final payout status instead of the button once one is open", async () => {
    useListHandler([{ ...closureRequest, balanceOwed: 250, hasOpenFinalPayout: true }]);
    renderPage();

    expect(await screen.findByText("Final payout in the finance queue")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Pay out balance for Camila" }),
    ).not.toBeInTheDocument();
  });

  it("offers no payout when nothing is owed", async () => {
    useListHandler([closureRequest]);
    renderPage();

    expect(await screen.findByText("Balance owed: Rs. 0")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Pay out balance for Camila" }),
    ).not.toBeInTheDocument();
  });

  it("explains a failed payout in plain words", async () => {
    useListHandler([{ ...closureRequest, balanceOwed: 250 }]);
    mswServer.use(
      http.post(`${LIST_URL}/request-1/final-payout`, () =>
        HttpResponse.json(
          { success: false, code: "FINAL_PAYOUT_NO_BANK_ACCOUNT", message: "Raw server text." },
          { status: 409 },
        ),
      ),
    );
    renderPage();

    await userEvent.click(
      await screen.findByRole("button", { name: "Pay out balance for Camila" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Pay out balance" }));

    expect(await screen.findByText(/no verified bank account yet/)).toBeInTheDocument();
  });

  it("lists what is still unsettled when completing is blocked", async () => {
    useListHandler([closureRequest]);
    mswServer.use(
      http.post(`${LIST_URL}/request-1/complete`, () =>
        HttpResponse.json(
          {
            success: false,
            code: "CLOSURE_BLOCKED",
            message: "This account can't be closed yet.",
            details: { reasons: ["BALANCE_TO_WITHDRAW", "BANK_ACCOUNT_NEEDED"] },
          },
          { status: 409 },
        ),
      ),
    );
    renderPage();

    await userEvent.click(
      await screen.findByRole("button", { name: "Complete closure for Camila" }),
    );
    await userEvent.type(screen.getByLabelText("Note"), "Checked.");
    await userEvent.click(screen.getByRole("button", { name: "Close account" }));

    const completeDialog = await screen.findByRole("dialog");
    expect(await within(completeDialog).findByText(/still owed a balance/)).toBeInTheDocument();
    expect(within(completeDialog).getByText(/no verified bank account/)).toBeInTheDocument();
  });

  it("lists the brand's unsettled money and orders when completing is blocked", async () => {
    useListHandler([closureRequest]);
    mswServer.use(
      http.post(`${LIST_URL}/request-1/complete`, () =>
        HttpResponse.json(
          {
            success: false,
            code: "CLOSURE_BLOCKED",
            message: "This account can't be closed yet.",
            details: {
              reasons: [
                "BRAND_ORDERS_OPEN",
                "BRAND_EARNINGS_PENDING",
                "BRAND_BALANCE_TO_WITHDRAW",
                "BRAND_WITHDRAWAL_IN_PROGRESS",
              ],
            },
          },
          { status: 409 },
        ),
      ),
    );
    renderPage();

    await userEvent.click(
      await screen.findByRole("button", { name: "Complete closure for Camila" }),
    );
    await userEvent.type(screen.getByLabelText("Note"), "Checked.");
    await userEvent.click(screen.getByRole("button", { name: "Close account" }));

    const completeDialog = await screen.findByRole("dialog");
    expect(await within(completeDialog).findByText(/brand has orders/)).toBeInTheDocument();
    expect(within(completeDialog).getByText(/brand's earnings/)).toBeInTheDocument();
    expect(within(completeDialog).getByText(/brand still has a balance/)).toBeInTheDocument();
    expect(within(completeDialog).getByText(/withdrawal for their brand/)).toBeInTheDocument();
  });

  it("offers Pay out balance for money left after a closure was completed", async () => {
    useListHandler([
      {
        ...closureRequest,
        status: "COMPLETED",
        resolvedAt: "2026-12-02T10:00:00.000Z",
        balanceOwed: 300,
        user: { ...closureRequest.user, accountStatus: "CLOSURE_REQUESTED" },
      },
    ]);
    renderPage();

    expect(
      await screen.findByRole("button", { name: "Pay out balance for Camila" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Balance owed/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Complete closure for Camila" })).toBeNull();
  });

  it("shows no payout for a completed closure whose account has been erased", async () => {
    useListHandler([
      {
        ...closureRequest,
        status: "COMPLETED",
        resolvedAt: "2026-12-02T10:00:00.000Z",
        balanceOwed: 0,
        user: { ...closureRequest.user, accountStatus: "ERASED" },
      },
    ]);
    renderPage();

    await screen.findByText("Camila");
    expect(screen.queryByText(/Balance owed/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Pay out balance/ })).toBeNull();
  });
});
