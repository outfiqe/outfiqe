import { API_BASE, mockBrandWorkspace, respondWithData } from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { BrandEarningsPage } from "./BrandEarningsPage";

const PAYOUTS_URL = `${API_BASE}/brand-payouts/me`;
const SUMMARY_URL = `${PAYOUTS_URL}/summary`;
const PERMISSION_KEYS = ["earnings:view"];

const summary = {
  totalPayouts: 9000,
  pending: 1000,
  available: 5000,
  withdrawn: 3000,
  buildCommissionEarnings: 400,
};

const payout = (overrides: Record<string, unknown> = {}) => ({
  id: "p-1",
  productName: "Linen shirt",
  imageUrl: null,
  fulfilmentGroupId: "g-1",
  grossAmount: 2000,
  platformFee: 200,
  netAmount: 1800,
  status: "AVAILABLE",
  platformFundedDiscountApplied: false,
  createdAt: "2026-12-01T00:00:00.000Z",
  ...overrides,
});

const serveEarnings = (items: unknown[], nextCursor: string | null = null) =>
  mswServer.use(
    http.get(SUMMARY_URL, () => respondWithData(summary)),
    http.get(PAYOUTS_URL, () => respondWithData({ items, nextCursor })),
  );

const renderEarnings = () => renderWithRouter(<BrandEarningsPage />, { path: "/brand/earnings" });

describe("BrandEarningsPage", () => {
  it("shows the earnings figures and the sales history", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    serveEarnings([payout()]);
    renderEarnings();

    const figures = within(await screen.findByLabelText("Earnings summary"));
    expect(await figures.findByText("Rs. 9,000")).toBeInTheDocument();
    expect(figures.getByText("Rs. 5,000")).toBeInTheDocument();
    expect(await screen.findByText("Linen shirt")).toBeInTheDocument();
    expect(
      screen.getByText("Sold for Rs. 2,000 · Outfiqe fee Rs. 200 · You earn Rs. 1,800"),
    ).toBeInTheDocument();
  });

  it("links a sale to its order for a role that can view orders", async () => {
    mockBrandWorkspace({ permissionKeys: ["earnings:view", "orders:view"] });
    serveEarnings([payout()]);
    renderEarnings();

    expect(await screen.findByRole("link", { name: /Linen shirt/ })).toHaveAttribute(
      "href",
      "/brand/orders/g-1",
    );
  });

  it("leaves sales unlinked for a role that cannot view orders", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    serveEarnings([payout()]);
    renderEarnings();

    await screen.findByText("Linen shirt");

    expect(screen.queryByRole("link", { name: /Linen shirt/ })).not.toBeInTheDocument();
  });

  it("offers no bank account or withdrawal controls", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    serveEarnings([payout()]);
    renderEarnings();

    await screen.findByText("Linen shirt");

    expect(screen.queryByRole("button", { name: /withdraw|bank/i })).not.toBeInTheDocument();
  });

  it("shows a loading state while the history loads", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    mswServer.use(
      http.get(SUMMARY_URL, () => respondWithData(summary)),
      http.get(PAYOUTS_URL, () => delay("infinite")),
    );
    renderEarnings();

    expect(
      await screen.findByRole("status", { name: "Loading sales history" }),
    ).toBeInTheDocument();
  });

  it("shows an empty line when there are no earnings", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    serveEarnings([]);
    renderEarnings();

    expect(await screen.findByText("No earnings yet. Sales show up here.")).toBeInTheDocument();
  });

  it("shows an error banner when the history fails", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    mswServer.use(
      http.get(SUMMARY_URL, () => respondWithData(summary)),
      http.get(PAYOUTS_URL, () =>
        HttpResponse.json({ success: false, message: "History is down." }, { status: 500 }),
      ),
    );
    renderEarnings();

    expect(await screen.findByText("History is down.")).toBeInTheDocument();
  });

  it("shows an error banner when the figures fail", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    mswServer.use(
      http.get(SUMMARY_URL, () =>
        HttpResponse.json({ success: false, message: "Figures are down." }, { status: 500 }),
      ),
      http.get(PAYOUTS_URL, () => respondWithData({ items: [], nextCursor: null })),
    );
    renderEarnings();

    expect(await screen.findByText("Figures are down.")).toBeInTheDocument();
  });

  it("tells the brand when a platform discount left the earnings unchanged", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    serveEarnings([payout({ platformFundedDiscountApplied: true, status: "VOIDED" })]);
    renderEarnings();

    expect(await screen.findByText(/Outfiqe paid for a discount/)).toBeInTheDocument();
    expect(screen.getByText("Voided")).toBeInTheDocument();
  });

  it("loads more history", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    mswServer.use(
      http.get(SUMMARY_URL, () => respondWithData(summary)),
      http.get(PAYOUTS_URL, ({ request }) => {
        const isSecondPage = new URL(request.url).searchParams.get("cursor") === "c-1";
        return respondWithData(
          isSecondPage
            ? { items: [payout({ id: "p-2", productName: "Wool coat" })], nextCursor: null }
            : { items: [payout()], nextCursor: "c-1" },
        );
      }),
    );
    renderEarnings();

    await userEvent.click(await screen.findByRole("button", { name: "Load more" }));

    expect(await screen.findByText("Wool coat")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Load more" })).toBeNull());
  });

  it("says so when the role cannot view earnings", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view"] });
    renderEarnings();

    expect(
      await screen.findByRole("heading", { name: "You don't have access to this page" }),
    ).toBeInTheDocument();
  });
});
