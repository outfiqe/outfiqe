import { API_BASE, mockBrandWorkspace, respondWithData } from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { BrandActivityPage } from "./BrandActivityPage";

const ACTIVITY_URL = `${API_BASE}/brands/me/activity`;
const FILTERS_URL = `${API_BASE}/brands/me/activity/filters`;

const entry = (overrides: Record<string, unknown> = {}) => ({
  id: "e-1",
  action: "products.update",
  outcome: "SUCCESS",
  attemptedPermission: null,
  actorUserId: "u-1",
  actorName: "Maya Gurung",
  actorAvatarUrl: null,
  actorBrandRole: "STAFF",
  targetType: "Product",
  targetId: "p-1",
  changes: { price: { from: 2500, to: 2000 } },
  createdAt: "2026-12-01T10:00:00.000Z",
  ...overrides,
});

const serveFilters = () =>
  mswServer.use(
    http.get(FILTERS_URL, () =>
      respondWithData({
        areas: ["products", "orders"],
        actors: [{ id: "u-1", name: "Maya Gurung" }],
      }),
    ),
  );

const serveEntries = (entries: unknown[], nextCursor: string | null = null) =>
  mswServer.use(http.get(ACTIVITY_URL, () => respondWithData({ entries, nextCursor })));

const renderActivity = () => renderWithRouter(<BrandActivityPage />, { path: "/brand/activity" });

describe("BrandActivityPage", () => {
  it("lists who did what, with the person's role", async () => {
    mockBrandWorkspace({ permissionKeys: ["activity_log:view"] });
    serveFilters();
    serveEntries([entry()]);
    renderActivity();

    expect(await screen.findByText(/Maya Gurung/)).toHaveTextContent("(staff)");
  });

  it("reveals the before and after values when an entry is expanded", async () => {
    mockBrandWorkspace({ permissionKeys: ["activity_log:view"] });
    serveFilters();
    serveEntries([entry()]);
    renderActivity();

    const toggle = await screen.findByRole("button", { name: /Maya Gurung/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/2500 → 2000/)).toBeInTheDocument();
  });

  it("says when an entry recorded no field changes", async () => {
    mockBrandWorkspace({ permissionKeys: ["activity_log:view"] });
    serveFilters();
    serveEntries([entry({ changes: {} })]);
    renderActivity();

    await userEvent.click(await screen.findByRole("button", { name: /Maya Gurung/ }));

    expect(screen.getByText("No field changes were recorded.")).toBeInTheDocument();
  });

  it("marks refused attempts", async () => {
    mockBrandWorkspace({ permissionKeys: ["activity_log:view"] });
    serveFilters();
    serveEntries([entry({ outcome: "DENIED", attemptedPermission: "self_dealing", changes: {} })]);
    renderActivity();

    expect(await screen.findByText("Refused")).toBeInTheDocument();
    expect(screen.getByText(/tried to act on their own order/)).toBeInTheDocument();
  });

  it("asks only for the chosen area", async () => {
    mockBrandWorkspace({ permissionKeys: ["activity_log:view"] });
    serveFilters();
    const areas: (string | null)[] = [];
    mswServer.use(
      http.get(ACTIVITY_URL, ({ request }) => {
        areas.push(new URL(request.url).searchParams.get("area"));
        return respondWithData({ entries: [], nextCursor: null });
      }),
    );
    renderActivity();

    await userEvent.click(await screen.findByRole("button", { name: "Orders" }));

    await waitFor(() => expect(areas).toContain("orders"));
    expect(await screen.findByText("Nothing matches these filters.")).toBeInTheDocument();
  });

  it("sends the date range as whole days", async () => {
    mockBrandWorkspace({ permissionKeys: ["activity_log:view"] });
    serveFilters();
    const requested: URLSearchParams[] = [];
    mswServer.use(
      http.get(ACTIVITY_URL, ({ request }) => {
        requested.push(new URL(request.url).searchParams);
        return respondWithData({ entries: [], nextCursor: null });
      }),
    );
    renderActivity();

    await userEvent.type(await screen.findByLabelText("From date"), "2026-12-01");

    await waitFor(() => expect(requested.some((params) => params.get("from"))).toBe(true));
  });

  it("shows the first-use empty line", async () => {
    mockBrandWorkspace({ permissionKeys: ["activity_log:view"] });
    serveFilters();
    serveEntries([]);
    renderActivity();

    expect(await screen.findByText(/No activity yet/)).toBeInTheDocument();
  });

  it("shows an error banner when the log cannot be loaded", async () => {
    mockBrandWorkspace({ permissionKeys: ["activity_log:view"] });
    serveFilters();
    mswServer.use(
      http.get(ACTIVITY_URL, () =>
        HttpResponse.json({ success: false, message: "Log is down." }, { status: 500 }),
      ),
    );
    renderActivity();

    expect(await screen.findByText("Log is down.")).toBeInTheDocument();
  });

  it("loads older entries on request", async () => {
    mockBrandWorkspace({ permissionKeys: ["activity_log:view"] });
    serveFilters();
    mswServer.use(
      http.get(ACTIVITY_URL, ({ request }) => {
        const isSecondPage = new URL(request.url).searchParams.get("cursor") === "c-1";
        return respondWithData(
          isSecondPage
            ? { entries: [entry({ id: "e-2", actorName: "Dil Rai" })], nextCursor: null }
            : { entries: [entry()], nextCursor: "c-1" },
        );
      }),
    );
    renderActivity();

    await userEvent.click(await screen.findByRole("button", { name: "Load more" }));

    expect(await screen.findByText(/Dil Rai/)).toBeInTheDocument();
    expect(screen.getByText(/Maya Gurung/)).toBeInTheDocument();
  });

  it("says so when the role cannot view the activity log", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view"] });
    renderActivity();

    expect(
      await screen.findByRole("heading", { name: "You don't have access to this page" }),
    ).toBeInTheDocument();
  });
});
