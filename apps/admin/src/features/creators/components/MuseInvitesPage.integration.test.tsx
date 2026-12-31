import { Toaster } from "@outfiqe/design-system";
import { mswServer } from "@test/integration/msw/server";
import { grantOnlyPlatformPermissions } from "@test/platformPermissionsMock";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { MuseInvitesPage } from "./MuseInvitesPage";

const INVITES_URL = "http://localhost:3000/api/muse-applications/invites";

const NO_INVITE_COUNTS = { ACTIVE: 0, USED: 0, REVOKED: 0, EXPIRED: 0 };

const okJson = (data: unknown, status = 200) =>
  HttpResponse.json({ success: true, message: "ok", data }, { status });

const errorJson = (code: string, status: number) =>
  HttpResponse.json({ success: false, message: "Server message.", code }, { status });

const invite = (id: string, handle: string, overrides: Record<string, unknown> = {}) => ({
  id,
  status: "ACTIVE",
  note: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  expiresAt: "2026-12-31T10:00:00.000Z",
  usedAt: null,
  revokedAt: null,
  invitee: { id: `user-${id}`, name: handle.toUpperCase(), handle, avatarUrl: null },
  invitedBy: { id: "staff-1", name: "Rina Staff" },
  ...overrides,
});

const renderPage = (search = "") =>
  renderWithRouter(
    <>
      <MuseInvitesPage />
      <Toaster />
    </>,
    { path: "/creators/invites", initialEntry: `/creators/invites${search}` },
  );

const openInviteModal = async () => {
  await userEvent.click(await screen.findByRole("button", { name: "Invite to apply" }));
  return screen.findByRole("dialog");
};

beforeEach(() => {
  mswServer.use(http.get(`${INVITES_URL}/counts`, () => okJson(NO_INVITE_COUNTS)));
});

afterEach(() => grantOnlyPlatformPermissions("platform:creators:manage"));

describe("MuseInvitesPage", () => {
  it("lists active invitations by default and requests the chosen status", async () => {
    const requestedStatuses: (string | null)[] = [];
    mswServer.use(
      http.get(INVITES_URL, ({ request }) => {
        const status = new URL(request.url).searchParams.get("status");
        requestedStatuses.push(status);
        return okJson({
          invites:
            status === "USED"
              ? [invite("i2", "bina", { status: "USED", usedAt: "2026-12-05T10:00:00.000Z" })]
              : [invite("i1", "ava", { note: "Loved her look" })],
          nextCursor: null,
        });
      }),
    );
    renderPage();

    expect(await screen.findByText("AVA")).toBeInTheDocument();
    expect(screen.getByText(/invited by Rina Staff/)).toBeInTheDocument();
    expect(screen.getByText("Note: Loved her look")).toBeInTheDocument();
    expect(requestedStatuses[0]).toBe("ACTIVE");

    await userEvent.click(screen.getByRole("button", { name: "Used" }));
    expect(await screen.findByText("BINA")).toBeInTheDocument();
    expect(screen.queryByText("AVA")).not.toBeInTheDocument();
    expect(requestedStatuses).toContain("USED");
  });

  it("searches through the API and counts each status", async () => {
    mswServer.use(
      http.get(`${INVITES_URL}/counts`, () => okJson({ ...NO_INVITE_COUNTS, ACTIVE: 3, USED: 1 })),
      http.get(INVITES_URL, ({ request }) => {
        const isSearching = new URL(request.url).searchParams.get("q") === "zoe";
        return okJson({ invites: isSearching ? [] : [invite("i1", "ava")], nextCursor: null });
      }),
    );
    renderPage();
    expect(await screen.findByText("AVA")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Active (3)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Used (1)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Expired" })).toBeInTheDocument();

    await userEvent.type(screen.getByRole("textbox", { name: "Search invitations" }), "zoe");

    expect(await screen.findByText('No invitations match "zoe".')).toBeInTheDocument();
  });

  it("loads the next page with the cursor", async () => {
    const cursors: (string | null)[] = [];
    mswServer.use(
      http.get(INVITES_URL, ({ request }) => {
        const cursor = new URL(request.url).searchParams.get("cursor");
        cursors.push(cursor);
        return cursor
          ? okJson({ invites: [invite("i2", "bina")], nextCursor: null })
          : okJson({ invites: [invite("i1", "ava")], nextCursor: "i1" });
      }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Load more" }));

    expect(await screen.findByText("BINA")).toBeInTheDocument();
    expect(screen.getByText("AVA")).toBeInTheDocument();
    expect(cursors).toEqual([null, "i1"]);
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
  });

  it("shows a per-status empty state", async () => {
    mswServer.use(http.get(INVITES_URL, () => okJson({ invites: [], nextCursor: null })));
    renderPage("?status=EXPIRED");

    expect(await screen.findByText("No invitations have expired.")).toBeInTheDocument();
  });

  it("shows an error with a retry", async () => {
    let shouldFail = true;
    mswServer.use(
      http.get(INVITES_URL, () =>
        shouldFail
          ? errorJson("INTERNAL", 500)
          : okJson({ invites: [invite("i1", "ava")], nextCursor: null }),
      ),
    );
    renderPage();

    const retryButton = await screen.findByRole("button", { name: "Try again" });
    shouldFail = false;
    await userEvent.click(retryButton);

    expect(await screen.findByText("AVA")).toBeInTheDocument();
  });

  it("hides the invite and revoke actions without the manage permission", async () => {
    grantOnlyPlatformPermissions("platform:creators:read");
    mswServer.use(
      http.get(INVITES_URL, () => okJson({ invites: [invite("i1", "ava")], nextCursor: null })),
    );
    renderPage();

    expect(await screen.findByText("AVA")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Invite to apply" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Revoke" })).not.toBeInTheDocument();
  });

  describe("invite modal", () => {
    beforeEach(() => {
      mswServer.use(http.get(INVITES_URL, () => okJson({ invites: [], nextCursor: null })));
    });

    it("sends the handle and note, then closes", async () => {
      let postedBody: unknown = null;
      mswServer.use(
        http.post(INVITES_URL, async ({ request }) => {
          postedBody = await request.json();
          return okJson(invite("i9", "ava"), 201);
        }),
      );
      renderPage();

      const dialog = await openInviteModal();
      await userEvent.type(within(dialog).getByLabelText("Member handle"), "@ava");
      await userEvent.type(within(dialog).getByLabelText("Note (optional)"), "Great looks");
      await userEvent.click(within(dialog).getByRole("button", { name: "Send invitation" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(postedBody).toEqual({ handle: "@ava", note: "Great looks" });
      expect(await screen.findByText("Invitation sent to @ava.")).toBeInTheDocument();
    });

    it("asks for a handle before calling the API", async () => {
      renderPage();

      const dialog = await openInviteModal();
      await userEvent.click(within(dialog).getByRole("button", { name: "Send invitation" }));

      expect(within(dialog).getByRole("alert")).toHaveTextContent("Enter the member's handle.");
    });

    it.each([
      ["USER_NOT_FOUND", 404, "No member has that handle. Check the spelling."],
      [
        "INVITE_TARGET_INVALID",
        422,
        "Only active shopper accounts can be invited. Brands, staff and suspended accounts cannot.",
      ],
      ["ALREADY_A_MUSE", 409, "This member is already a muse."],
      ["ACTIVE_APPLICATION_EXISTS", 409, "This member already has a muse application in review."],
      [
        "REAPPLY_COOLDOWN",
        409,
        "This member applied recently and has to wait before applying again.",
      ],
      ["INVITE_ALREADY_ACTIVE", 409, "This member already has an open invitation."],
    ])("explains %s in plain words and keeps the modal open", async (code, status, copy) => {
      mswServer.use(http.post(INVITES_URL, () => errorJson(code, status)));
      renderPage();

      const dialog = await openInviteModal();
      await userEvent.type(within(dialog).getByLabelText("Member handle"), "ava");
      await userEvent.click(within(dialog).getByRole("button", { name: "Send invitation" }));

      expect(await within(dialog).findByRole("alert")).toHaveTextContent(copy);
    });
  });

  describe("revoking", () => {
    it("asks for confirmation, revokes and refreshes the list", async () => {
      let isRevoked = false;
      let revokedId: string | null = null;
      mswServer.use(
        http.get(INVITES_URL, () =>
          okJson({
            invites: isRevoked ? [] : [invite("i1", "ava")],
            nextCursor: null,
          }),
        ),
        http.delete(`${INVITES_URL}/:id`, ({ params }) => {
          revokedId = String(params.id);
          isRevoked = true;
          return okJson(invite("i1", "ava", { status: "REVOKED" }));
        }),
      );
      renderPage();

      await userEvent.click(await screen.findByRole("button", { name: "Revoke" }));
      const dialog = await screen.findByRole("dialog");
      expect(dialog).toHaveTextContent("@ava will no longer be able to apply");
      await userEvent.click(within(dialog).getByRole("button", { name: "Revoke invitation" }));

      expect(await screen.findByText("Invitation revoked.")).toBeInTheDocument();
      expect(revokedId).toBe("i1");
      expect(
        await screen.findByText("No open invitations. Invite a member to apply."),
      ).toBeInTheDocument();
    });

    it("explains when the invitation was already used", async () => {
      mswServer.use(
        http.get(INVITES_URL, () => okJson({ invites: [invite("i1", "ava")], nextCursor: null })),
        http.delete(`${INVITES_URL}/:id`, () => errorJson("INVITE_NOT_ACTIVE", 409)),
      );
      renderPage();

      await userEvent.click(await screen.findByRole("button", { name: "Revoke" }));
      await userEvent.click(
        within(await screen.findByRole("dialog")).getByRole("button", {
          name: "Revoke invitation",
        }),
      );

      expect(
        await screen.findByText("That invitation was already used or withdrawn."),
      ).toBeInTheDocument();
    });
  });
});
