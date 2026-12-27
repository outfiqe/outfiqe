import { mswServer } from "@test/integration/msw/server";
import { createQueryClientWrapper } from "@test/integration/queryClientWrapper";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/features/auth";

import { WalletSection } from "./WalletSection";

vi.mock("@/features/auth", () => ({ useAuth: vi.fn() }));
vi.mock("@/features/withdraw", () => ({
  OwnerType: { BUSINESS: "BUSINESS" },
  WithdrawSection: () => <section aria-label="Withdrawals" />,
}));

const SUMMARY_URL = "/api/brand-payouts/me/summary";
const SALES_URL = "/api/brand-payouts/me";

const okJson = (data: unknown) => HttpResponse.json({ success: true, message: "ok", data });
const failure = () =>
  HttpResponse.json({ success: false, message: "Server error" }, { status: 500 });

const summary = {
  totalPayouts: 12_000,
  pending: 2_000,
  available: 7_000,
  withdrawn: 3_000,
  buildCommissionEarnings: 450,
};

const sale = (overrides: Record<string, unknown> = {}) => ({
  id: "sale-1",
  productName: "Linen Shirt",
  imageUrl: null,
  fulfilmentGroupId: "group-1",
  grossAmount: 2000,
  platformFee: 200,
  netAmount: 1800,
  status: "AVAILABLE",
  platformFundedDiscountApplied: false,
  createdAt: "2026-10-01T00:00:00.000Z",
  ...overrides,
});

const renderWallet = () => render(<WalletSection />, { wrapper: createQueryClientWrapper() });

beforeEach(() => {
  vi.mocked(useAuth).mockReturnValue({ isAuthenticated: true } as ReturnType<typeof useAuth>);
  mswServer.use(
    http.get(SUMMARY_URL, () => okJson(summary)),
    http.get(SALES_URL, () => okJson({ items: [], nextCursor: null })),
  );
});

describe("WalletSection", () => {
  it("shows the earnings figures and says when there are no sales", async () => {
    renderWallet();

    expect(await screen.findByText("Rs. 12,000")).toBeInTheDocument();
    expect(screen.getByText("From builds")).toBeInTheDocument();
    expect(screen.getByText("Rs. 450")).toBeInTheDocument();
    expect(await screen.findByText("No earnings yet. Sales show up here.")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Withdrawals" })).toBeInTheDocument();
  });

  it("links a sale to its order only when it has one, and loads more", async () => {
    mswServer.use(
      http.get(SALES_URL, ({ request }) =>
        new URL(request.url).searchParams.get("cursor")
          ? okJson({
              items: [sale({ id: "sale-2", productName: "Wool Cap", fulfilmentGroupId: null })],
              nextCursor: null,
            })
          : okJson({ items: [sale()], nextCursor: "sale-1" }),
      ),
    );
    renderWallet();

    expect(await screen.findByRole("link", { name: /Linen Shirt/ })).toHaveAttribute(
      "href",
      "/manage-orders/group-1",
    );
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));

    expect(await screen.findByText("Wool Cap")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Wool Cap/ })).not.toBeInTheDocument();
  });

  it("shows errors instead of zero figures or an empty history", async () => {
    mswServer.use(http.get(SUMMARY_URL, failure), http.get(SALES_URL, failure));
    renderWallet();

    expect(
      await screen.findByText("We couldn't load your wallet balance right now. Please try again."),
    ).toBeInTheDocument();
    expect(await screen.findByText(/couldn.t load your sales/i)).toBeInTheDocument();
    expect(screen.queryByText("Rs. 0")).not.toBeInTheDocument();
    expect(screen.queryByText("No earnings yet. Sales show up here.")).not.toBeInTheDocument();
  });
});
