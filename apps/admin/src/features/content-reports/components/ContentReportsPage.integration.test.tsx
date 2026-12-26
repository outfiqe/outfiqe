import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import type { ContentReport } from "@/features/content-reports/api/contentReportsSchemas";
import { ContentReportsPage } from "@/features/content-reports/components/ContentReportsPage";

const API_BASE = "http://localhost:3000/api";

const aReport = (overrides: Partial<ContentReport> = {}): ContentReport => ({
  id: "report-1",
  targetType: "CREATOR_LOOK",
  targetId: "look-1",
  reason: "SPAM",
  note: "This is a bot drop.",
  source: "USER",
  status: "OPEN",
  createdAt: "2026-09-08T00:00:00.000Z",
  resolvedAt: null,
  resolutionNote: null,
  reporterName: null,
  target: {
    lookId: "look-1",
    outfitId: null,
    productId: null,
    imageUrl: "https://cdn.test/look-1.jpg",
    discoveryStatus: "ELIGIBLE",
    snippet: "Buy followers at cheapfollowers.test",
    isRemoved: false,
    author: { id: "creator-1", name: "Asha Rai", handle: "asharai", contentFlagCount: 2 },
  },
  ...overrides,
});

const stub = (openItems: ContentReport[]) => {
  mswServer.use(
    http.get(`${API_BASE}/content-reports/open-count`, () =>
      HttpResponse.json({ success: true, message: "ok", data: { openCount: openItems.length } }),
    ),
    http.get(`${API_BASE}/content-reports`, ({ request }) => {
      const status = new URL(request.url).searchParams.get("status");
      return HttpResponse.json({
        success: true,
        message: "ok",
        data: { items: status === "OPEN" || !status ? openItems : [], nextCursor: null },
      });
    }),
  );
};

const renderPage = () => renderWithRouter(<ContentReportsPage />, { path: "/content-reports" });

describe("ContentReportsPage", () => {
  it("lists an open report with the target preview and prior-removal count", async () => {
    stub([aReport()]);
    renderPage();

    expect(await screen.findByText(/Buy followers at cheapfollowers\.test/)).toBeInTheDocument();
    expect(screen.getByText("2 prior removals")).toBeInTheDocument();
    expect(screen.getByText(/This is a bot drop\./)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open (1)" })).toBeInTheDocument();
    expect(screen.getByText(/1 open\./)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open (1)" }).parentElement).toHaveClass("flex-wrap");
  });

  it("labels a reported build and links to its page on the storefront", async () => {
    stub([
      aReport({
        targetType: "OUTFIT_BUILD",
        targetId: "outfit-1",
        target: {
          lookId: null,
          outfitId: "outfit-1",
          productId: null,
          imageUrl: null,
          discoveryStatus: null,
          snippet: "Dashain look",
          isRemoved: false,
          author: { id: "owner-1", name: "Sita Rai", handle: "sita", contentFlagCount: 0 },
        },
      }),
    ]);
    renderPage();

    expect(await screen.findByText("Reported build")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View build" }).getAttribute("href")).toMatch(
      /\/builds\/outfit-1$/,
    );
  });

  it("flags an automatic duplicate-photo report and shows the drop's discovery status", async () => {
    stub([
      aReport({
        reason: "INTELLECTUAL_PROPERTY",
        source: "SYSTEM_DUPLICATE_IMAGE",
        note: "Photo matches look look-9.",
        reporterName: null,
        target: { ...aReport().target!, discoveryStatus: "HELD_REVIEW" },
      }),
    ]);
    renderPage();

    expect(await screen.findByText("Duplicate photo (automatic)")).toBeInTheDocument();
    expect(screen.getByText("Held: under review")).toBeInTheDocument();
    expect(screen.getByText(/Automatic note/)).toBeInTheDocument();
  });

  it("does not flag a viewer-submitted report as automatic", async () => {
    stub([aReport()]);
    renderPage();

    await screen.findByText(/Buy followers at cheapfollowers\.test/);
    expect(screen.queryByText("Duplicate photo (automatic)")).not.toBeInTheDocument();
    expect(screen.getByText("Shown in Explore")).toBeInTheDocument();
  });

  it("resolves a report by removing the content", async () => {
    let body: unknown;
    stub([aReport()]);
    mswServer.use(
      http.post(`${API_BASE}/content-reports/report-1/resolve`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ success: true, message: "ok", data: { contentRemoved: true } });
      }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Resolve" }));

    const dialog = await screen.findByRole("dialog");
    await userEvent.type(
      within(dialog).getByLabelText(/Resolution note/),
      "Confirmed spam, removed.",
    );
    await userEvent.click(within(dialog).getByRole("button", { name: "Resolve" }));

    await waitFor(() =>
      expect(body).toEqual({ action: "REMOVE_CONTENT", note: "Confirmed spam, removed." }),
    );
  });

  it("disables the remove-content option once the content is already gone", async () => {
    stub([aReport({ target: { ...aReport().target!, isRemoved: true } })]);
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Resolve" }));
    const dialog = await screen.findByRole("dialog");

    expect(within(dialog).getByRole("radio", { name: /Remove content/ })).toBeDisabled();
    expect(within(dialog).getByText(/already been removed/)).toBeInTheDocument();
  });

  it("shows a fallback when the reported content no longer exists at all", async () => {
    stub([aReport({ target: null })]);
    renderPage();

    expect(await screen.findByText(/no longer exists/)).toBeInTheDocument();
  });

  it("reads the status filter from the URL on load", async () => {
    const requestedStatuses: (string | null)[] = [];
    mswServer.use(
      http.get(`${API_BASE}/content-reports/open-count`, () =>
        HttpResponse.json({ success: true, message: "ok", data: { openCount: 0 } }),
      ),
      http.get(`${API_BASE}/content-reports`, ({ request }) => {
        requestedStatuses.push(new URL(request.url).searchParams.get("status"));
        return HttpResponse.json({
          success: true,
          message: "ok",
          data: { items: [], nextCursor: null },
        });
      }),
    );

    renderWithRouter(<ContentReportsPage />, {
      path: "/content-reports",
      initialEntry: "/content-reports?status=ACTIONED",
    });

    await waitFor(() => expect(requestedStatuses).toContain("ACTIONED"));
  });

  it("puts the chosen status in the URL and refetches", async () => {
    const requestedStatuses: (string | null)[] = [];
    mswServer.use(
      http.get(`${API_BASE}/content-reports/open-count`, () =>
        HttpResponse.json({ success: true, message: "ok", data: { openCount: 0 } }),
      ),
      http.get(`${API_BASE}/content-reports`, ({ request }) => {
        requestedStatuses.push(new URL(request.url).searchParams.get("status"));
        return HttpResponse.json({
          success: true,
          message: "ok",
          data: { items: [], nextCursor: null },
        });
      }),
    );

    const { router } = renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Dismissed" }));

    await waitFor(() => expect(router.state.location.search).toEqual({ status: "DISMISSED" }));
    await waitFor(() => expect(requestedStatuses).toContain("DISMISSED"));
  });

  it("describes a reported product by its seller and what removal does", async () => {
    stub([
      aReport({
        targetType: "PRODUCT",
        targetId: "product-1",
        reason: "COUNTERFEIT",
        target: {
          lookId: null,
          outfitId: null,
          productId: "product-1",
          imageUrl: null,
          discoveryStatus: null,
          snippet: "Test jacket",
          isRemoved: false,
          author: { id: "brand-1", name: "Meridian Apparel", handle: null, contentFlagCount: 0 },
        },
      }),
    ]);
    renderPage();

    expect(await screen.findByText("Counterfeit")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View product" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Resolve" }));

    expect(screen.getByText("Sold by Meridian Apparel")).toBeInTheDocument();
    expect(screen.getByText("Takes this product off the storefront now.")).toBeInTheDocument();
  });
});
