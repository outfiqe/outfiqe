import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { MoneyBreakdownSection } from "./MoneyBreakdownSection";

const MONEY_BREAKDOWN_URL = "http://localhost:3000/api/admin/financial-rollup/money-breakdown";

const PLATFORM_MARGIN = {
  platformFees: 4_000,
  deliveryIncome: 1_000,
  codHandlingIncome: 500,
  refundedOrderFees: 100,
  gatewayCosts: 300,
  courierCosts: {
    total: 800,
    actual: 400,
    quoted: 200,
    standard: 200,
    bookedParcels: 10,
    parcelsWithUnknownCost: 0,
  },
  museCommissions: 1_500,
  buildCommissionsToBrands: 200,
  platformCouponCosts: 250,
  outfiqeCoveredRefunds: 300,
  platformProfit: 2_050,
};

const MONEY_BREAKDOWN = {
  range: "30d",
  collected: 100_000,
  refunded: 0,
  held: 100_000,
  brandsOwed: 60_000,
  brandsPaid: 30_000,
  musesOwed: 1_000,
  musesPaid: 500,
  gatewayFees: 200,
  platformKeeps: 3_300,
  orderFees: 1_500,
  cancelledNotRefunded: 0,
  couponSpend: 0,
  unexplained: 0,
  platformMargin: PLATFORM_MARGIN,
};

const mockMoneyBreakdown = (platformMargin: typeof PLATFORM_MARGIN) => {
  mswServer.use(
    http.get(MONEY_BREAKDOWN_URL, () =>
      HttpResponse.json({
        success: true,
        message: "ok",
        data: { ...MONEY_BREAKDOWN, platformMargin },
      }),
    ),
  );
};

const findProfitSection = () =>
  screen.findByRole("region", { name: "What the platform really earns" });

const metricRowValue = (section: ReturnType<typeof within>, label: string) => {
  const metricRow = section.getByText(label).parentElement?.parentElement;
  if (!metricRow) throw new Error(`No metric row labelled ${label}`);
  return within(metricRow);
};

const renderSection = () => renderWithRouter(<MoneyBreakdownSection />, { path: "/overview" });

describe("MoneyBreakdownSection platform profit", () => {
  it("lists what the platform earns and every cost, ending in the profit", async () => {
    mockMoneyBreakdown(PLATFORM_MARGIN);
    renderSection();

    const profitSection = within(await findProfitSection());

    expect(profitSection.getByText("Platform fees")).toBeInTheDocument();
    expect(profitSection.getByText("Rs. 1,000")).toBeInTheDocument();
    expect(
      metricRowValue(profitSection, "Payment gateway fees").getByText("Rs. -300"),
    ).toBeInTheDocument();
    expect(profitSection.getByText(/Rs\. 400 confirmed by the courier/)).toBeInTheDocument();
    expect(profitSection.getByText("Platform profit")).toBeInTheDocument();
    expect(profitSection.getByText("Rs. 2,050")).toBeInTheDocument();
    expect(profitSection.queryByText(/Courier cost isn't set/)).not.toBeInTheDocument();
  });

  it("says how many parcels have no courier cost instead of guessing", async () => {
    mockMoneyBreakdown({
      ...PLATFORM_MARGIN,
      courierCosts: { ...PLATFORM_MARGIN.courierCosts, parcelsWithUnknownCost: 3 },
    });
    renderSection();

    expect(
      await screen.findByText(/Courier cost isn't set for 3 parcels, so they aren't counted/),
    ).toBeInTheDocument();
  });

  it("uses the singular for a single parcel", async () => {
    mockMoneyBreakdown({
      ...PLATFORM_MARGIN,
      courierCosts: { ...PLATFORM_MARGIN.courierCosts, parcelsWithUnknownCost: 1 },
    });
    renderSection();

    expect(
      await screen.findByText(/Courier cost isn't set for 1 parcel, so it isn't counted/),
    ).toBeInTheDocument();
  });

  it("shows a cost that is zero as zero, not minus zero", async () => {
    mockMoneyBreakdown({ ...PLATFORM_MARGIN, platformCouponCosts: 0 });
    renderSection();

    const profitSection = within(await findProfitSection());

    expect(profitSection.queryByText("Rs. -0")).not.toBeInTheDocument();
    expect(profitSection.getByText("Coupons the platform paid for")).toBeInTheDocument();
  });
});
