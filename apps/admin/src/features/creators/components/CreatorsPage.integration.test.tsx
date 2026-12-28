import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { CreatorsPage } from "./CreatorsPage";

const LIST_URL = "http://localhost:3000/api/muse-applications";

const okJson = (data: unknown) => HttpResponse.json({ success: true, message: "ok", data });

const applicationRow = (id: string, name: string, overrides: Record<string, unknown> = {}) => ({
  id,
  status: "PENDING_REVIEW",
  method: "SOCIAL_PROFILE",
  submittedAt: new Date().toISOString(),
  applicant: { id: `user-${id}`, name, handle: name.toLowerCase(), avatarUrl: null },
  socialPlatform: "INSTAGRAM",
  socialHandle: `${name.toLowerCase()}.styles`,
  photoCount: 0,
  hasReusedPhotos: false,
  ...overrides,
});

const renderPage = (search = "") =>
  renderWithRouter(<CreatorsPage />, {
    path: "/creators",
    initialEntry: `/creators${search}`,
  });

describe("CreatorsPage", () => {
  it("lists active applications with who, how they applied and the status", async () => {
    let requestedUrl: URL | null = null;
    mswServer.use(
      http.get(LIST_URL, ({ request }) => {
        requestedUrl = new URL(request.url);
        return okJson({
          applications: [
            applicationRow("a1", "Ava"),
            applicationRow("a2", "Bina", {
              method: "OUTFIT_PHOTOS",
              socialPlatform: null,
              socialHandle: null,
              photoCount: 4,
              status: "UNDER_REVIEW",
            }),
          ],
          nextCursor: null,
        });
      }),
    );
    renderPage();

    expect(await screen.findByText("Ava")).toBeInTheDocument();
    expect(requestedUrl!.searchParams.has("status")).toBe(false);
    expect(screen.getByText("Social profile · Instagram @ava.styles")).toBeInTheDocument();
    expect(screen.getByText("Outfit photos · 4 photos")).toBeInTheDocument();
    expect(screen.getByText("Pending review", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("Under review", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Ava/ })).toHaveAttribute("href", "/creators/a1");
  });

  it("warns about reused photos", async () => {
    mswServer.use(
      http.get(LIST_URL, () =>
        okJson({
          applications: [
            applicationRow("a1", "Ava"),
            applicationRow("a2", "Bina", { hasReusedPhotos: true }),
          ],
          nextCursor: null,
        }),
      ),
    );
    renderPage();

    const reusedRow = (await screen.findByRole("link", { name: /Bina/ })).closest("li")!;
    expect(within(reusedRow).getByText("Reused photo")).toBeInTheDocument();
    expect(screen.getAllByText("Reused photo")).toHaveLength(1);
  });

  it("filters by the picked status", async () => {
    const requestedStatuses: (string | null)[] = [];
    mswServer.use(
      http.get(LIST_URL, ({ request }) => {
        requestedStatuses.push(new URL(request.url).searchParams.get("status"));
        return okJson({ applications: [], nextCursor: null });
      }),
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Rejected" }));

    await waitFor(() => expect(requestedStatuses).toContain("REJECTED"));
    expect(await screen.findByText("No rejected applications.")).toBeInTheDocument();
  });

  it("starts on the status named in the address", async () => {
    let requestedStatus: string | null = null;
    mswServer.use(
      http.get(LIST_URL, ({ request }) => {
        requestedStatus = new URL(request.url).searchParams.get("status");
        return okJson({ applications: [], nextCursor: null });
      }),
    );
    renderPage("?status=APPROVED");

    expect(await screen.findByText("No approved applications yet.")).toBeInTheDocument();
    expect(requestedStatus).toBe("APPROVED");
    expect(screen.getByRole("button", { name: "Approved", pressed: true })).toBeInTheDocument();
  });

  it("searches after typing", async () => {
    const requestedSearches: (string | null)[] = [];
    mswServer.use(
      http.get(LIST_URL, ({ request }) => {
        requestedSearches.push(new URL(request.url).searchParams.get("q"));
        return okJson({ applications: [], nextCursor: null });
      }),
    );
    const user = userEvent.setup();
    renderPage();

    await user.type(await screen.findByRole("textbox", { name: "Search applications" }), "sita");

    await waitFor(() => expect(requestedSearches).toContain("sita"));
    expect(await screen.findByText("No applications match your search.")).toBeInTheDocument();
  });

  it("says when nothing is waiting", async () => {
    mswServer.use(http.get(LIST_URL, () => okJson({ applications: [], nextCursor: null })));
    renderPage();

    expect(
      await screen.findByText("No applications are waiting for a decision."),
    ).toBeInTheDocument();
  });

  it("loads the next page", async () => {
    mswServer.use(
      http.get(LIST_URL, ({ request }) => {
        const cursor = new URL(request.url).searchParams.get("cursor");
        return cursor
          ? okJson({ applications: [applicationRow("a2", "Bina")], nextCursor: null })
          : okJson({ applications: [applicationRow("a1", "Ava")], nextCursor: "a1" });
      }),
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Load more" }));

    expect(await screen.findByText("Bina")).toBeInTheDocument();
    expect(screen.getByText("Ava")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
  });

  it("shows an error and retries", async () => {
    let shouldFail = true;
    mswServer.use(
      http.get(LIST_URL, () =>
        shouldFail
          ? HttpResponse.json(
              { success: false, message: "Could not load applications.", code: "INTERNAL_ERROR" },
              { status: 500 },
            )
          : okJson({ applications: [applicationRow("a1", "Ava")], nextCursor: null }),
      ),
    );
    const user = userEvent.setup();
    renderPage();

    const retryButton = await screen.findByRole("button", { name: "Try again" });
    shouldFail = false;
    await user.click(retryButton);

    expect(await screen.findByText("Ava")).toBeInTheDocument();
  });
});
