import { mswServer } from "@test/integration/msw/server";
import { createQueryClientWrapper } from "@test/integration/queryClientWrapper";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConnectedAccounts } from "./ConnectedAccounts";

const LINKED_ACCOUNTS_URL = "/api/auth/oauth/linked";
const GOOGLE_LINK_START_URL = "/api/auth/oauth/google/link/start";
const GOOGLE_AUTHORIZATION_URL = "https://accounts.google.com/o/oauth2/v2/auth?state=abc";

const stubNavigation = () => {
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  return assign;
};

const clickConnectGoogle = async () => {
  const user = userEvent.setup();
  const [connectGoogle] = await screen.findAllByRole("button", { name: "Connect" });
  if (!connectGoogle) throw new Error("Expected a Connect button for Google");
  await user.click(connectGoogle);
};

afterEach(() => {
  vi.unstubAllGlobals();
});

const mockLinkedAccounts = (
  accounts: { provider: string; emailAtLinkTime: string; connectedAt: string }[],
) => {
  mswServer.use(
    http.get(LINKED_ACCOUNTS_URL, () =>
      HttpResponse.json({ success: true, message: "Linked accounts.", data: { accounts } }),
    ),
  );
};

const renderConnectedAccounts = (hasPassword: boolean) =>
  render(<ConnectedAccounts hasPassword={hasPassword} />, { wrapper: createQueryClientWrapper() });

describe("ConnectedAccounts", () => {
  it("shows both providers as not connected when nothing is linked", async () => {
    mockLinkedAccounts([]);

    renderConnectedAccounts(true);

    expect(await screen.findAllByText("Not connected")).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Connect" })).toHaveLength(2);
  });

  it("shows a connected provider with its linked email and a disconnect action", async () => {
    mockLinkedAccounts([
      { provider: "google", emailAtLinkTime: "ava@gmail.com", connectedAt: "2026-08-01T00:00:00Z" },
    ]);

    renderConnectedAccounts(true);

    expect(await screen.findByText("Connected as ava@gmail.com")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Disconnect" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connect" })).toBeInTheDocument();
  });

  it("starts the connection with a POST and sends the browser to the provider", async () => {
    mockLinkedAccounts([]);
    mswServer.use(
      http.post(GOOGLE_LINK_START_URL, () =>
        HttpResponse.json({
          success: true,
          message: "Continue with your provider to connect the account.",
          data: { authorizationUrl: GOOGLE_AUTHORIZATION_URL },
        }),
      ),
    );
    const assign = stubNavigation();

    renderConnectedAccounts(true);
    await clickConnectGoogle();

    await waitFor(() => expect(assign).toHaveBeenCalledWith(GOOGLE_AUTHORIZATION_URL));
  });

  it("shows an error and stays on the page when the connection cannot start", async () => {
    mockLinkedAccounts([]);
    mswServer.use(
      http.post(GOOGLE_LINK_START_URL, () =>
        HttpResponse.json(
          { success: false, message: "Too many connection attempts.", code: "RATE_LIMITED" },
          { status: 429 },
        ),
      ),
    );
    const assign = stubNavigation();

    renderConnectedAccounts(true);
    await clickConnectGoogle();

    expect(await screen.findByText("Something went wrong. Please try again.")).toBeInTheDocument();
    expect(assign).not.toHaveBeenCalled();
  });

  it("blocks disconnecting a password-less account's sole connected provider", async () => {
    mockLinkedAccounts([
      { provider: "google", emailAtLinkTime: "ava@gmail.com", connectedAt: "2026-08-01T00:00:00Z" },
    ]);
    const user = userEvent.setup();

    renderConnectedAccounts(false);
    await screen.findByText("Connected as ava@gmail.com");
    await user.click(screen.getByRole("button", { name: "Disconnect" }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/is currently your only way to sign in/)).toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Password")).not.toBeInTheDocument();
  });

  it("asks for a password before disconnecting when the account has one", async () => {
    mockLinkedAccounts([
      { provider: "google", emailAtLinkTime: "ava@gmail.com", connectedAt: "2026-08-01T00:00:00Z" },
    ]);
    mswServer.use(
      http.delete("/api/auth/oauth/google/link", () =>
        HttpResponse.json({ success: true, message: "Account disconnected.", data: null }),
      ),
    );
    const user = userEvent.setup();

    renderConnectedAccounts(true);
    await screen.findByText("Connected as ava@gmail.com");
    await user.click(screen.getByRole("button", { name: "Disconnect" }));

    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("Password"), "correct-horse-battery");
    await user.click(within(dialog).getByRole("button", { name: "Disconnect" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
