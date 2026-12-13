import { mswServer } from "@test/integration/msw/server";
import { grantOnlyPlatformPermissions } from "@test/platformPermissionsMock";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor } from "@testing-library/react";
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
  renderWithRouter(<AccountClosuresPage />, { path: "/compliance/account-closures" });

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
});
