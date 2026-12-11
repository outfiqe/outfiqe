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
  payoutDetails: { isAwaitingNewDetails: false, hasActiveLink: false, activeLinkExpiresAt: null },
  user: {
    id: "user-1",
    name: "Camila",
    email: "camila@outfiqe.test",
    role: "BRAND_OWNER",
    accountStatus: "ACTIVE",
  },
};

const LINK_EXPIRES_AT = "2026-12-20T10:00:00.000Z";

const awaitingDetailsRequest = (hasActiveLink: boolean) => ({
  ...closureRequest,
  status: "COMPLETED",
  resolvedAt: "2026-12-02T10:00:00.000Z",
  payoutDetails: {
    isAwaitingNewDetails: true,
    hasActiveLink,
    activeLinkExpiresAt: hasActiveLink ? LINK_EXPIRES_AT : null,
  },
});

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

  it("shows nothing about bank details when the closure is not waiting for them", async () => {
    useListHandler([{ ...closureRequest, status: "COMPLETED" }]);
    renderPage();

    expect(await screen.findByText("camila@outfiqe.test")).toBeInTheDocument();
    expect(screen.queryByText(/Waiting for new bank details/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /bank details link/ })).not.toBeInTheDocument();
  });

  it("hides the link buttons without the manage permission", async () => {
    grantOnlyPlatformPermissions("platform:compliance:read");
    useListHandler([awaitingDetailsRequest(true)]);
    renderPage();

    expect(await screen.findByText(/Waiting for new bank details\./)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Send a new link/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Revoke/ })).not.toBeInTheDocument();
  });

  it("offers to email a link when none is active, after confirming", async () => {
    let issuedLinks = 0;
    useListHandler([awaitingDetailsRequest(false)]);
    mswServer.use(
      http.post(`${LIST_URL}/request-1/payout-detail-link`, () => {
        issuedLinks += 1;
        return HttpResponse.json({ success: true, data: null });
      }),
    );
    renderPage();

    expect(await screen.findByText(/No active link\./)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Revoke/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Email bank details link/ }));
    expect(screen.getByText("Email a bank details link to Camila?")).toBeInTheDocument();
    expect(issuedLinks).toBe(0);
    await userEvent.click(screen.getByRole("button", { name: "Send link" }));

    await waitFor(() => expect(issuedLinks).toBe(1));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Send link" })).toBeNull());
  });

  it("offers a new link and a revoke when one is active", async () => {
    useListHandler([awaitingDetailsRequest(true)]);
    renderPage();

    expect(await screen.findByText(/Link sent, expires/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Send a new link/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Revoke bank details link/ })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Email bank details link/ }),
    ).not.toBeInTheDocument();
  });

  it("requires a reason to revoke the link and sends it", async () => {
    let revokeBody: unknown;
    useListHandler([awaitingDetailsRequest(true)]);
    mswServer.use(
      http.post(`${LIST_URL}/request-1/payout-detail-link/revoke`, async ({ request }) => {
        revokeBody = await request.json();
        return HttpResponse.json({ success: true, data: null });
      }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: /Revoke bank details link/ }));
    await userEvent.click(screen.getByRole("button", { name: "Revoke link" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Write a short note to continue.");
    expect(revokeBody).toBeUndefined();

    await userEvent.type(screen.getByLabelText("Reason"), "Holder asked us to stop");
    await userEvent.click(screen.getByRole("button", { name: "Revoke link" }));

    await waitFor(() => expect(revokeBody).toEqual({ reason: "Holder asked us to stop" }));
  });

  it("shows the server's message in the modal when sending the link fails", async () => {
    useListHandler([awaitingDetailsRequest(false)]);
    mswServer.use(
      http.post(`${LIST_URL}/request-1/payout-detail-link`, () =>
        HttpResponse.json(
          {
            success: false,
            code: "CLOSURE_PAYOUT_LINK_EMAIL_FAILED",
            message: "The email could not be sent.",
          },
          { status: 502 },
        ),
      ),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: /Email bank details link/ }));
    await userEvent.click(screen.getByRole("button", { name: "Send link" }));

    expect(await screen.findByText("The email could not be sent.")).toBeInTheDocument();
  });
});
