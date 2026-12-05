import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { AcceptanceRecordsPage } from "./AcceptanceRecordsPage";

const API_BASE = "http://localhost:3000/api";

const record = {
  id: "acceptance-1",
  documentType: "TERMS_OF_SERVICE",
  versionNumber: 1,
  title: "Test terms",
  signatoryName: null,
  signatoryRole: null,
  source: "REGISTRATION",
  acceptedAt: "2026-12-01T10:00:00.000Z",
  userName: "Camila",
  userEmail: "camila@outfiqe.test",
  brandName: null,
  ipAddress: "127.0.0.1",
};

const useHandlers = (acceptances: object[], requests: URL[] = []) =>
  mswServer.use(
    http.get(`${API_BASE}/platform/policies/acceptance-counts`, () =>
      HttpResponse.json({
        success: true,
        data: {
          counts: [
            {
              documentType: "TERMS_OF_SERVICE",
              versionId: "version-1",
              versionNumber: 1,
              acceptedCount: 3,
              pendingCount: 2,
            },
          ],
        },
      }),
    ),
    http.get(`${API_BASE}/platform/policies/acceptances`, ({ request }) => {
      requests.push(new URL(request.url));
      return HttpResponse.json({ success: true, data: { acceptances, nextCursor: null } });
    }),
  );

const renderPage = () =>
  renderWithRouter(<AcceptanceRecordsPage />, { path: "/compliance/acceptances" });

describe("AcceptanceRecordsPage", () => {
  it("shows the counts and records and filters by email", async () => {
    const requests: URL[] = [];
    useHandlers([record], requests);
    renderPage();

    expect(await screen.findByText("3 accepted · 2 pending")).toBeInTheDocument();
    expect(await screen.findByText("camila@outfiqe.test")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Email"), "camila");

    await waitFor(() => expect(requests.at(-1)?.searchParams.get("userEmail")).toBe("camila"));
  });

  it("shows an empty state", async () => {
    useHandlers([]);
    renderPage();

    expect(await screen.findByText("No acceptances match these filters.")).toBeInTheDocument();
  });
});
