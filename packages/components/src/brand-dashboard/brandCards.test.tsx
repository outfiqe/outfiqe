import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { platformComponents } from "../testing/brandDashboardFixtures";
import type { BrandPickupLocationCardLocation } from "./brandDashboard.types";
import { BrandEarningsTiles } from "./BrandEarningsTiles";
import { BrandPickupLocationCard } from "./BrandPickupLocationCard";
import { OverviewEmptyLine, OverviewListCard, OverviewListRow } from "./OverviewListCard";

const pickupLocation: BrandPickupLocationCardLocation = {
  label: "Main store",
  contactName: "Asha",
  contactPhone: "9800000000",
  address: "Jhamsikhel",
  landmark: "Near the park",
  city: "Lalitpur",
  latitude: 27.6,
  longitude: 85.3,
  openingNote: "Open 10 to 6",
  isDefault: false,
  isCoveredByOutfiqePickup: true,
};

const renderPickupLocation = (overrides: Partial<BrandPickupLocationCardLocation> = {}) => {
  const makeMain = vi.fn();
  render(
    <BrandPickupLocationCard
      pickupLocation={{ ...pickupLocation, ...overrides }}
      isMakingMain={false}
      isRemoving={false}
      onMakeMain={makeMain}
      onEdit={vi.fn()}
      onRemove={vi.fn()}
    />,
  );
  return makeMain;
};

describe("BrandEarningsTiles", () => {
  it("shows every total", () => {
    render(
      <BrandEarningsTiles
        totals={{
          totalPayouts: 9000,
          pending: 1000,
          available: 5000,
          withdrawn: 3000,
          buildCommissionEarnings: 400,
        }}
      />,
    );

    const earningsSummary = within(screen.getByRole("group", { name: "Earnings summary" }));
    for (const total of ["Rs. 9,000", "Rs. 1,000", "Rs. 5,000", "Rs. 3,000", "Rs. 400"]) {
      expect(earningsSummary.getByText(total)).toBeInTheDocument();
    }
  });

  it("announces loading until the totals arrive", () => {
    render(<BrandEarningsTiles totals={undefined} />);

    expect(screen.getByRole("status", { name: "Loading earnings" })).toBeInTheDocument();
  });
});

describe("BrandPickupLocationCard", () => {
  it("shows a covered location with its map pin and can make it the main one", async () => {
    const makeMain = renderPickupLocation();

    expect(screen.getByText("Outfiqe collects your orders from here.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the map pin" })).toHaveAttribute(
      "href",
      "https://www.google.com/maps/search/?api=1&query=27.6,85.3",
    );
    await userEvent.click(screen.getByRole("button", { name: "Make main" }));
    expect(makeMain).toHaveBeenCalledOnce();
  });

  it("warns about an uncovered main location", () => {
    renderPickupLocation({ isDefault: true, isCoveredByOutfiqePickup: false, latitude: null });

    expect(screen.getByText("No pickup here yet")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Make main" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});

describe("OverviewListCard", () => {
  it("links rows that have somewhere to go and leaves the others as text", () => {
    render(
      <OverviewListCard title="Best sellers" description="Last 30 days">
        <OverviewListRow
          {...platformComponents}
          href="/products/p-1"
          imageUrl="https://img.test/front.jpg"
          title="Linen shirt"
          detail="5 sold"
          value="Rs. 9,000"
        />
        <OverviewListRow
          {...platformComponents}
          title="Wool scarf"
          detail="1 sold"
          value="Rs. 900"
        />
        <OverviewEmptyLine>Nothing else.</OverviewEmptyLine>
      </OverviewListCard>,
    );

    expect(screen.getByRole("heading", { name: "Best sellers" })).toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByText("Wool scarf")).toBeInTheDocument();
    expect(screen.getByText("Nothing else.")).toBeInTheDocument();
  });
});
