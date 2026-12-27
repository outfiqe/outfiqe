import { Toaster } from "@outfiqe/design-system";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { UsersPage } from "@/features/users/components/UsersPage";

const API_BASE = "http://localhost:3000/api";
const MODAL_OPEN_TIMEOUT_MS = 4000;

const activeUser = {
  id: "user-1",
  email: "ava@outfiqe.test",
  name: "Ava Martinez",
  handle: "ava",
  avatarUrl: null,
  role: "CUSTOMER",
  isCreator: false,
  emailVerified: true,
  accountStatus: "ACTIVE",
  suspendedAt: null,
  suspendedBy: null,
  suspensionReason: null,
  suspensionExpiresAt: null,
  postingRestrictedUntil: null,
  createdAt: "2026-01-01T00:00:00.000Z",
};

const renderPage = () =>
  renderWithRouter(
    <>
      <UsersPage />
      <Toaster />
    </>,
    { path: "/users" },
  );

const mockUsersList = (users: unknown[]) => {
  mswServer.use(
    http.get(`${API_BASE}/users`, () =>
      HttpResponse.json({ success: true, message: "ok", data: { items: users, nextCursor: null } }),
    ),
  );
};

const mockUsersOnlyWhenSearching = (users: unknown[]) => {
  mswServer.use(
    http.get(`${API_BASE}/users`, ({ request }) => {
      const isSearching = new URL(request.url).searchParams.has("q");
      return HttpResponse.json({
        success: true,
        message: "ok",
        data: { items: isSearching ? users : [], nextCursor: null },
      });
    }),
  );
};

describe("UsersPage", () => {
  it("lists recent accounts without the start-typing hint before anything is searched", async () => {
    mockUsersList([activeUser]);

    renderPage();

    await screen.findByText("Ava Martinez");
    expect(screen.queryByText("Start typing to find an account.")).not.toBeInTheDocument();
  });

  it("shows the start-typing hint when there are no accounts and no search", async () => {
    mockUsersList([]);

    renderPage();

    expect(await screen.findByText("Start typing to find an account.")).toBeInTheDocument();
  });

  it("remembers the search for the way back without putting it in the URL", async () => {
    const user = userEvent.setup();
    mockUsersList([activeUser]);

    const { router } = renderPage();
    await user.type(await screen.findByPlaceholderText(/search by name/i), "ava");

    await waitFor(() => expect(router.state.location.state).toMatchObject({ recordSearch: "ava" }));
    expect(router.state.location.search).toEqual({});
  });

  it("finds a user by search and suspends them with a reason", async () => {
    const user = userEvent.setup();
    mockUsersOnlyWhenSearching([activeUser]);
    mswServer.use(
      http.post(`${API_BASE}/platform/users/user-1/suspend`, () =>
        HttpResponse.json({ success: true, message: "Account suspended.", data: null }),
      ),
    );

    renderPage();
    await user.type(await screen.findByPlaceholderText(/search by name/i), "ava");

    await screen.findByText("Ava Martinez");
    await user.click(screen.getByRole("button", { name: "Suspend" }));

    const reasonField = await screen.findByLabelText(/reason \(shown to the user\)/i, undefined, {
      timeout: MODAL_OPEN_TIMEOUT_MS,
    });
    await user.type(reasonField, "Reported for spam");
    await user.click(screen.getByRole("button", { name: "Confirm suspension" }));

    await waitFor(
      () =>
        expect(
          screen.queryByRole("heading", { name: "Suspend Ava Martinez" }),
        ).not.toBeInTheDocument(),
      { timeout: MODAL_OPEN_TIMEOUT_MS },
    );
    expect(
      await screen.findByText("Account suspended.", undefined, { timeout: MODAL_OPEN_TIMEOUT_MS }),
    ).toBeInTheDocument();
  });

  it("surfaces a server error inline when suspending fails", async () => {
    const user = userEvent.setup();
    mockUsersOnlyWhenSearching([activeUser]);
    mswServer.use(
      http.post(`${API_BASE}/platform/users/user-1/suspend`, () =>
        HttpResponse.json(
          {
            success: false,
            message: "This account is already suspended.",
            code: "ALREADY_SUSPENDED",
          },
          { status: 409 },
        ),
      ),
    );

    renderPage();
    await user.type(await screen.findByPlaceholderText(/search by name/i), "ava");

    await screen.findByText("Ava Martinez");
    await user.click(screen.getByRole("button", { name: "Suspend" }));
    const reasonField = await screen.findByLabelText(/reason \(shown to the user\)/i, undefined, {
      timeout: MODAL_OPEN_TIMEOUT_MS,
    });
    await user.type(reasonField, "Reported for spam");
    await user.click(screen.getByRole("button", { name: "Confirm suspension" }));

    expect(await screen.findByText("This account is already suspended.")).toBeInTheDocument();
  });

  it("hides moderation actions for admin accounts", async () => {
    const user = userEvent.setup();
    mockUsersList([{ ...activeUser, id: "admin-1", name: "Site Admin", role: "ADMIN" }]);

    renderPage();
    await user.type(await screen.findByPlaceholderText(/search by name/i), "admin");

    await screen.findByText("Site Admin");
    expect(screen.queryByRole("button", { name: "Suspend" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ban" })).not.toBeInTheDocument();
  });

  describe("posting restriction", () => {
    const restrictedUser = {
      ...activeUser,
      postingRestrictedUntil: "2999-01-01T00:00:00.000Z",
    };

    it("shows when posting is restricted until and lifts it after confirming", async () => {
      const user = userEvent.setup();
      mockUsersList([restrictedUser]);
      let liftCalled = false;
      mswServer.use(
        http.post(`${API_BASE}/platform/users/user-1/clear-posting-restriction`, () => {
          liftCalled = true;
          return HttpResponse.json({ success: true, message: "ok", data: null });
        }),
      );

      renderPage();
      expect(await screen.findByText(/Posting restricted until/)).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Lift posting restriction" }));
      await user.click(
        await screen.findByRole(
          "button",
          { name: "Lift restriction" },
          {
            timeout: MODAL_OPEN_TIMEOUT_MS,
          },
        ),
      );

      await waitFor(() => expect(liftCalled).toBe(true));
      expect(
        await screen.findByText("Posting restriction lifted.", undefined, {
          timeout: MODAL_OPEN_TIMEOUT_MS,
        }),
      ).toBeInTheDocument();
    });

    it("shows the server message inline when the restriction was already lifted", async () => {
      const user = userEvent.setup();
      mockUsersList([restrictedUser]);
      mswServer.use(
        http.post(`${API_BASE}/platform/users/user-1/clear-posting-restriction`, () =>
          HttpResponse.json(
            {
              success: false,
              message: "This account is not posting-restricted.",
              code: "NOT_POSTING_RESTRICTED",
            },
            { status: 409 },
          ),
        ),
      );

      renderPage();
      await screen.findByText(/Posting restricted until/);
      await user.click(screen.getByRole("button", { name: "Lift posting restriction" }));
      await user.click(
        await screen.findByRole(
          "button",
          { name: "Lift restriction" },
          {
            timeout: MODAL_OPEN_TIMEOUT_MS,
          },
        ),
      );

      expect(
        await screen.findByText("This account is not posting-restricted.", undefined, {
          timeout: MODAL_OPEN_TIMEOUT_MS,
        }),
      ).toBeInTheDocument();
    });

    it("does not show a restriction that has already expired", async () => {
      mockUsersList([{ ...activeUser, postingRestrictedUntil: "2020-01-01T00:00:00.000Z" }]);

      renderPage();

      await screen.findByText("Ava Martinez");
      expect(screen.queryByText(/Posting restricted until/)).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Lift posting restriction" }),
      ).not.toBeInTheDocument();
    });
  });
});
