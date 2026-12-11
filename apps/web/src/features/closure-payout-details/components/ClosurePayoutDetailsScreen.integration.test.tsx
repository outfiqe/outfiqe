import { mswServer } from "@test/integration/msw/server";
import { createQueryClientWrapper } from "@test/integration/queryClientWrapper";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ClosurePayoutDetailsScreen } from "./ClosurePayoutDetailsScreen";

const { searchParams } = vi.hoisted(() => ({ searchParams: new URLSearchParams() }));

vi.mock("next/navigation", () => ({ useSearchParams: () => searchParams }));

const LINK_TOKEN = "single-use-token";
const BANK_ID = "bank-1";
const ACCOUNT_NUMBER = "0123456789012";
const VERIFY_PATH = "/api/account-closure/payout-details/verify";
const SUBMIT_PATH = "/api/account-closure/payout-details";
const BANKS_PATH = "/api/account-closure/payout-details/banks";

const envelope = (data: unknown) => ({ success: true, message: "Done.", data });

const invalidLinkResponse = () =>
  HttpResponse.json(
    {
      success: false,
      code: "CLOSURE_PAYOUT_LINK_INVALID",
      message: "This link is no longer valid.",
    },
    { status: 410 },
  );

const useValidLink = () =>
  mswServer.use(
    http.post(VERIFY_PATH, () => HttpResponse.json(envelope({ valid: true }))),
    http.get(BANKS_PATH, () =>
      HttpResponse.json(
        envelope([
          { id: BANK_ID, name: "Test Bank", code: "TB", type: "COMMERCIAL", logoUrl: null },
        ]),
      ),
    ),
  );

const renderScreen = () =>
  render(<ClosurePayoutDetailsScreen />, { wrapper: createQueryClientWrapper() });

const fillForm = async ({ confirmation = ACCOUNT_NUMBER } = {}) => {
  await userEvent.selectOptions(await screen.findByLabelText("Bank"), BANK_ID);
  await userEvent.type(screen.getByLabelText("Account holder name"), "Asha Gurung");
  await userEvent.type(screen.getByLabelText("Account number"), ACCOUNT_NUMBER);
  await userEvent.type(screen.getByLabelText("Confirm account number"), confirmation);
  await userEvent.type(screen.getByLabelText("Branch"), "Thamel");
};

const pressSend = () => userEvent.click(screen.getByRole("button", { name: "Send bank details" }));

beforeEach(() => {
  searchParams.set("token", LINK_TOKEN);
});

describe("ClosurePayoutDetailsScreen", () => {
  it("shows a loading state while the link is checked", async () => {
    mswServer.use(
      http.post(VERIFY_PATH, async () => {
        await delay("infinite");
        return HttpResponse.json(envelope({ valid: true }));
      }),
    );

    renderScreen();

    expect(await screen.findByRole("status")).toHaveTextContent("Checking your link");
  });

  it("sends the token in the request body, never in the address", async () => {
    const seen: { url: string; body: unknown }[] = [];
    mswServer.use(
      http.post(VERIFY_PATH, async ({ request }) => {
        seen.push({ url: request.url, body: await request.json() });
        return HttpResponse.json(envelope({ valid: true }));
      }),
    );

    renderScreen();

    expect(await screen.findByRole("heading", { name: "Send your bank details" })).toBeVisible();
    expect(seen).toHaveLength(1);
    expect(seen[0]?.body).toEqual({ token: LINK_TOKEN });
    expect(seen[0]?.url).not.toContain(LINK_TOKEN);
  });

  it("says the link is no longer valid when it is used, expired or revoked", async () => {
    mswServer.use(http.post(VERIFY_PATH, invalidLinkResponse));

    renderScreen();

    expect(
      await screen.findByRole("heading", { name: "This link is no longer valid" }),
    ).toBeVisible();
  });

  it("asks for the emailed link when there is no token, without calling the server", () => {
    searchParams.delete("token");
    const replaceState = vi.spyOn(window.history, "replaceState");

    renderScreen();

    expect(screen.getByRole("heading", { name: "Open the link from your email" })).toBeVisible();
    expect(replaceState).not.toHaveBeenCalled();
    replaceState.mockRestore();
  });

  it("removes the token from the address bar once it has been read", async () => {
    useValidLink();
    window.history.pushState(null, "", `/closure-payout-details?token=${LINK_TOKEN}`);

    renderScreen();

    expect(await screen.findByLabelText("Bank")).toBeVisible();
    expect(window.location.search).toBe("");
    expect(window.location.pathname).toBe("/closure-payout-details");
  });

  it("offers another try when the check fails for a reason other than the link", async () => {
    mswServer.use(
      http.post(VERIFY_PATH, () =>
        HttpResponse.json(
          { success: false, code: "RATE_LIMITED", message: "Too many attempts." },
          { status: 429 },
        ),
      ),
    );

    renderScreen();

    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't check this link");
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
  });

  it("shows field errors and sends nothing until the form is valid", async () => {
    useValidLink();
    const submissions: unknown[] = [];
    mswServer.use(
      http.post(SUBMIT_PATH, async ({ request }) => {
        submissions.push(await request.json());
        return HttpResponse.json(envelope(null), { status: 201 });
      }),
    );
    renderScreen();
    await screen.findByLabelText("Bank");

    await pressSend();

    expect(await screen.findByText("Select a bank.")).toBeVisible();
    expect(submissions).toEqual([]);
  });

  it("refuses a confirmation that does not match the account number", async () => {
    useValidLink();
    renderScreen();

    await fillForm({ confirmation: "999999" });
    await pressSend();

    expect(await screen.findByText("Account numbers do not match.")).toBeVisible();
  });

  it("submits the details with the token and then confirms receipt", async () => {
    useValidLink();
    const submissions: unknown[] = [];
    mswServer.use(
      http.post(SUBMIT_PATH, async ({ request }) => {
        submissions.push(await request.json());
        return HttpResponse.json(envelope(null), { status: 201 });
      }),
    );
    renderScreen();

    await fillForm();
    await pressSend();

    expect(
      await screen.findByRole("heading", { name: "We received your bank details" }),
    ).toBeVisible();
    expect(screen.getByText(/check them before we pay/)).toBeVisible();
    expect(submissions).toEqual([
      {
        token: LINK_TOKEN,
        bankId: BANK_ID,
        accountName: "Asha Gurung",
        accountNumber: ACCOUNT_NUMBER,
        confirmAccountNumber: ACCOUNT_NUMBER,
        branchName: "Thamel",
      },
    ]);
  });

  it("shows the invalid link message when the link stops working before submitting", async () => {
    useValidLink();
    mswServer.use(http.post(SUBMIT_PATH, invalidLinkResponse));
    renderScreen();

    await fillForm();
    await pressSend();

    expect(
      await screen.findByRole("heading", { name: "This link is no longer valid" }),
    ).toBeVisible();
  });

  it("keeps the form and shows the message when submitting fails for another reason", async () => {
    useValidLink();
    mswServer.use(
      http.post(SUBMIT_PATH, () =>
        HttpResponse.json(
          {
            success: false,
            code: "BANK_NOT_FOUND",
            message: "This bank isn't available for selection.",
          },
          { status: 404 },
        ),
      ),
    );
    renderScreen();

    await fillForm();
    await pressSend();

    expect(await screen.findByText("This bank isn't available for selection.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Send bank details" })).toBeEnabled();
  });

  it("explains when the list of banks cannot be loaded and lets the person retry", async () => {
    mswServer.use(
      http.post(VERIFY_PATH, () => HttpResponse.json(envelope({ valid: true }))),
      http.get(BANKS_PATH, () =>
        HttpResponse.json(
          { success: false, code: "INTERNAL_ERROR", message: "Something went wrong." },
          { status: 500 },
        ),
      ),
    );

    renderScreen();

    expect(await screen.findByText(/couldn't load the list of banks/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
  });
});
