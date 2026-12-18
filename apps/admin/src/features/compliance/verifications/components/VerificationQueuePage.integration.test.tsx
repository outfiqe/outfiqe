import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { VerificationQueuePage } from "./VerificationQueuePage";

const API_BASE = "http://localhost:3000/api";
const LIST_URL = `${API_BASE}/platform/brand-compliance/verifications`;

const listedBrand = {
  brandId: "brand-1",
  brandName: "Meridian Apparel",
  accountStatus: "ACTIVE",
  isSellingHeld: true,
  verificationStatus: "SUBMITTED",
  legalName: "Meridian Apparel Test Entity",
  submittedAt: "2026-12-01T10:00:00.000Z",
  reviewedAt: null,
};

const renderPage = () => renderWithRouter(<VerificationQueuePage />, { path: "/compliance" });

describe("VerificationQueuePage", () => {
  it("lists the submissions awaiting review and filters by status", async () => {
    const requestedStatuses: (string | null)[] = [];
    mswServer.use(
      http.get(LIST_URL, ({ request }) => {
        requestedStatuses.push(new URL(request.url).searchParams.get("status"));
        return HttpResponse.json({
          success: true,
          data: { brands: [listedBrand], nextCursor: null },
        });
      }),
    );
    renderPage();

    expect(await screen.findByRole("link", { name: "Meridian Apparel" })).toBeInTheDocument();
    expect(screen.getByText("On hold")).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText("Filter by verification status"), "ALL");

    await screen.findByRole("link", { name: "Meridian Apparel" });
    expect(requestedStatuses).toEqual(["SUBMITTED", null]);
  });

  it("shows an empty state", async () => {
    mswServer.use(
      http.get(LIST_URL, () =>
        HttpResponse.json({ success: true, data: { brands: [], nextCursor: null } }),
      ),
    );
    renderPage();

    expect(await screen.findByText("No brands match this filter.")).toBeInTheDocument();
  });

  it("offers a retry when the list can't be loaded", async () => {
    mswServer.use(http.get(LIST_URL, () => new HttpResponse(null, { status: 500 })));
    renderPage();

    expect(await screen.findByText("Couldn't load brand verifications.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
