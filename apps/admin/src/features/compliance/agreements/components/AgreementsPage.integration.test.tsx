import { mswServer } from "@test/integration/msw/server";
import { grantOnlyPlatformPermissions } from "@test/platformPermissionsMock";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { AgreementsPage } from "./AgreementsPage";

const API_BASE = "http://localhost:3000/api";
const LIST_URL = `${API_BASE}/platform/policies/TERMS_OF_SERVICE/versions`;

const draft = {
  id: "version-2",
  documentType: "TERMS_OF_SERVICE",
  versionNumber: 2,
  title: "Test terms draft",
  changeSummary: null,
  requiresReacceptance: true,
  effectiveAt: null,
  publishedAt: null,
  status: "DRAFT",
};

const published = {
  ...draft,
  id: "version-1",
  versionNumber: 1,
  title: "Test terms",
  effectiveAt: "2026-12-01T00:00:00.000Z",
  publishedAt: "2026-12-01T00:00:00.000Z",
  status: "PUBLISHED",
};

const useVersionHandlers = (versions: object[]) =>
  mswServer.use(
    http.get(LIST_URL, () =>
      HttpResponse.json({ success: true, data: { versions, nextCursor: null } }),
    ),
    http.get(`${API_BASE}/platform/policies/versions/version-2`, () =>
      HttpResponse.json({ success: true, data: { ...draft, body: "## Heading\n\n- Point" } }),
    ),
  );

const renderPage = () => renderWithRouter(<AgreementsPage />, { path: "/compliance/agreements" });

describe("AgreementsPage", () => {
  it("warns that publishing is permanent and shows the effective date", async () => {
    let publishBody: unknown;
    useVersionHandlers([draft, published]);
    mswServer.use(
      http.post(`${API_BASE}/platform/policies/versions/version-2/publish`, async ({ request }) => {
        publishBody = await request.json();
        return HttpResponse.json({ success: true, data: null });
      }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Edit draft" }));
    await userEvent.click(await screen.findByRole("button", { name: "Publish" }));

    expect(screen.getByText(/Publishing can't be undone/)).toBeInTheDocument();
    expect(screen.getByText("Effective date:")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Publish version" }));
    await waitFor(() => expect(publishBody).toEqual({}));
  });

  it("creates a first draft", async () => {
    let draftBody: unknown;
    useVersionHandlers([]);
    mswServer.use(
      http.post(LIST_URL, async ({ request }) => {
        draftBody = await request.json();
        return HttpResponse.json({ success: true, data: { ...draft, body: "Text" } });
      }),
    );
    renderPage();

    expect(await screen.findByText("No versions yet.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "New draft" }));
    await userEvent.type(await screen.findByLabelText("Title"), "Test terms draft");
    await userEvent.type(screen.getByLabelText("Document text"), "Text");
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));

    await waitFor(() =>
      expect(draftBody).toEqual({
        title: "Test terms draft",
        body: "Text",
        changeSummary: null,
        requiresReacceptance: false,
      }),
    );
  });

  it("is read only without the manage permission", async () => {
    grantOnlyPlatformPermissions("platform:compliance:read");
    useVersionHandlers([draft, published]);
    renderPage();

    expect(await screen.findByRole("button", { name: "View version 1" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit draft" })).not.toBeInTheDocument();
  });
});
