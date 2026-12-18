import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { describe, expect, it } from "vitest";

import { LOGISTICS_API_BASE, okJson } from "../../testing/logisticsFixtures";
import { CoverageGapsPage } from "./CoverageGapsPage";

const COVERAGE_GAPS_URL = `${LOGISTICS_API_BASE}/coverage-gaps`;
const PAGE_PATH = "/delivery-zones/coverage-gaps";

const buildGap = (overrides: Record<string, unknown> = {}) => ({
  kind: "PRICED_BUT_UNSERVED",
  locationId: "municipality-godawari",
  hubId: null,
  brandId: null,
  label: "Godawari, Lalitpur",
  detail: "This area has a delivery price, but no active hub has a delivery partner covering it.",
  ...overrides,
});

describe("CoverageGapsPage", () => {
  it("groups gaps by kind with a plain-language explanation and links to fix them", async () => {
    mswServer.use(
      http.get(COVERAGE_GAPS_URL, () =>
        okJson({
          gaps: [
            buildGap(),
            buildGap({ locationId: "municipality-bhaktapur", label: "Bhaktapur" }),
            buildGap({
              kind: "BRAND_PICKUP_UNCOVERED",
              locationId: "municipality-kirtipur",
              brandId: "brand-1",
              label: "Fit Studio",
              detail: "This brand's default pickup address isn't in any hub's pickup area.",
            }),
          ],
        }),
      ),
    );
    renderWithRouter(<CoverageGapsPage />, { path: PAGE_PATH });

    const pricedGroup = await screen.findByRole("region", {
      name: "Priced but no courier delivers there (2)",
    });
    expect(within(pricedGroup).getByText("Godawari, Lalitpur")).toBeInTheDocument();
    expect(within(pricedGroup).getByText("Bhaktapur")).toBeInTheDocument();
    expect(
      within(pricedGroup).getByText(/no active hub has a courier covering them/),
    ).toBeInTheDocument();
    expect(
      within(pricedGroup).getByRole("link", { name: "Add courier coverage" }),
    ).toBeInTheDocument();
    expect(
      within(pricedGroup).getByRole("link", { name: "Review delivery zones" }),
    ).toBeInTheDocument();

    const brandGroup = screen.getByRole("region", {
      name: "Brand pickup not covered by any hub (1)",
    });
    expect(within(brandGroup).getByText("Fit Studio")).toBeInTheDocument();
    expect(
      within(brandGroup).getByRole("link", { name: "Edit hub pickup areas" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: /Delivery works but cash can't be collected/ }),
    ).not.toBeInTheDocument();
  });

  it("says there are no coverage gaps when everything lines up", async () => {
    mswServer.use(http.get(COVERAGE_GAPS_URL, () => okJson({ gaps: [] })));
    renderWithRouter(<CoverageGapsPage />, { path: PAGE_PATH });

    expect(await screen.findByText("No coverage gaps")).toBeInTheDocument();
  });

  it("offers a retry when the gaps can't be loaded", async () => {
    let requestCount = 0;
    mswServer.use(
      http.get(COVERAGE_GAPS_URL, () => {
        requestCount += 1;
        return requestCount === 1
          ? okJson({ message: "Server error" }, 500)
          : okJson({ gaps: [buildGap()] });
      }),
    );
    const user = userEvent.setup();
    renderWithRouter(<CoverageGapsPage />, { path: PAGE_PATH });

    expect(await screen.findByText("We couldn't load the coverage gaps.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Godawari, Lalitpur")).toBeInTheDocument();
  });
});
