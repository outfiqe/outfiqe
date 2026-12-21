import {
  buildPickupLocationResponse,
  BUSINESS_DETAILS_URL,
  PICKUP_LOCATIONS_URL,
  serveProductOptions,
} from "@test/brandProductMocks";
import {
  API_BASE,
  mockBrandWorkspace,
  respondWithData,
  respondWithError,
} from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor } from "@testing-library/react";
import { http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { BrandProductsPage } from "./BrandProductsPage";

const CREATOR = ["products:view", "products:create"];
const PICKUP_MESSAGE = /Make a pickup location inside an Outfiqe pickup area/;

const requested = { pickupLocations: 0, businessDetails: 0 };

const servePickupLocations = (pickupLocations: unknown[]) =>
  mswServer.use(
    http.get(PICKUP_LOCATIONS_URL, () => {
      requested.pickupLocations += 1;
      return respondWithData({ pickupLocations });
    }),
  );

const serveBusinessDetails = (verification: { status: string } | null) =>
  mswServer.use(
    http.get(BUSINESS_DETAILS_URL, () => {
      requested.businessDetails += 1;
      return respondWithData({ verification });
    }),
  );

const renderPage = async () => {
  renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });
  return screen.findByText(/No products yet/);
};

const newProductButton = () => screen.getByRole("button", { name: "New product" });

beforeEach(() => {
  requested.pickupLocations = 0;
  requested.businessDetails = 0;
  serveProductOptions();
  mswServer.use(
    http.get(`${API_BASE}/products/mine`, () =>
      respondWithData({ products: [], nextCursor: null }),
    ),
  );
});

describe("Pickup location warning", () => {
  it("blocks adding and links to pickup locations for someone who manages them", async () => {
    mockBrandWorkspace({ permissionKeys: [...CREATOR, "pickup_locations:manage"] });
    servePickupLocations([buildPickupLocationResponse({ isCoveredByOutfiqePickup: false })]);
    await renderPage();

    expect(await screen.findByText(PICKUP_MESSAGE)).toBeInTheDocument();
    expect(newProductButton()).toBeDisabled();
    expect(screen.getByRole("link", { name: "Set up pickup location" })).toHaveAttribute(
      "href",
      "/brand/pickup-locations",
    );
  });

  it("says whom to ask when the viewer cannot manage pickup locations", async () => {
    mockBrandWorkspace({ permissionKeys: [...CREATOR, "orders:view"] });
    servePickupLocations([]);
    await renderPage();

    expect(
      await screen.findByText("Ask someone who manages pickup locations to set this up."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Set up pickup location" })).not.toBeInTheDocument();
  });

  it("is not checked for a role that may not read pickup locations", async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR });
    servePickupLocations([]);
    await renderPage();

    await waitFor(() => expect(newProductButton()).toBeEnabled());
    expect(requested.pickupLocations).toBe(0);
    expect(screen.queryByText(PICKUP_MESSAGE)).not.toBeInTheDocument();
  });

  it("is not checked for someone who cannot add products", async () => {
    mockBrandWorkspace({ permissionKeys: ["products:view", "orders:view"] });
    servePickupLocations([]);
    serveBusinessDetails(null);
    await renderPage();

    expect(requested).toEqual({ pickupLocations: 0, businessDetails: 0 });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("leaves adding open when the check fails", async () => {
    mockBrandWorkspace({ permissionKeys: [...CREATOR, "orders:view"] });
    mswServer.use(
      http.get(PICKUP_LOCATIONS_URL, () => {
        requested.pickupLocations += 1;
        return respondWithError("INTERNAL_ERROR", "Down", 500);
      }),
    );
    await renderPage();

    await waitFor(() => expect(requested.pickupLocations).toBeGreaterThan(0));
    expect(newProductButton()).toBeEnabled();
    expect(screen.queryByText(PICKUP_MESSAGE)).not.toBeInTheDocument();
  });
});

describe("Business details warning", () => {
  it.each([
    [null, "Add your business details before adding a product."],
    [
      { status: "REJECTED" },
      "Your business details were sent back. Update them before adding a product.",
    ],
  ])("blocks the owner and links to the business details page", async (verification, message) => {
    mockBrandWorkspace({ permissionKeys: CREATOR, isSuperAdmin: true });
    serveBusinessDetails(verification);
    await renderPage();

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(newProductButton()).toBeDisabled();
    expect(screen.getByRole("link", { name: "Open business details" })).toHaveAttribute(
      "href",
      expect.stringMatching(/\/compliance$/),
    );
  });

  it("is never asked for by staff, who the server would refuse", async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR });
    serveBusinessDetails(null);
    await renderPage();

    await waitFor(() => expect(newProductButton()).toBeEnabled());
    expect(requested.businessDetails).toBe(0);
  });

  it("leaves adding open when the check fails", async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR, isSuperAdmin: true });
    mswServer.use(
      http.get(BUSINESS_DETAILS_URL, () => {
        requested.businessDetails += 1;
        return respondWithError("INTERNAL_ERROR", "Down", 500);
      }),
    );
    await renderPage();

    await waitFor(() => expect(requested.businessDetails).toBeGreaterThan(0));
    expect(newProductButton()).toBeEnabled();
    expect(screen.queryByRole("link", { name: "Open business details" })).not.toBeInTheDocument();
  });
});
