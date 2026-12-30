import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mswServer } from "@test/integration/msw/server";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse, type JsonBodyType } from "msw";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/features/auth";

import { ProductsSection } from "./ProductsSection";

vi.mock("@/features/auth", () => ({ useAuth: vi.fn() }));

vi.mock("./ProductModal", () => ({ ProductModal: () => null }));
vi.mock("./EditProductModal", () => ({ EditProductModal: () => null }));
vi.mock("./StockModal", () => ({ StockModal: () => null }));
vi.mock("./DiscountModal", () => ({ DiscountModal: () => null }));

const stubList = (status: number, body: JsonBodyType) => {
  mswServer.use(http.get("/api/products/mine", () => HttpResponse.json(body, { status })));
};

const renderSection = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return render(<ProductsSection />, { wrapper });
};

const listedProduct = {
  id: "product-1",
  name: "Linen Shirt",
  price: 2000,
  effectivePrice: 2000,
  activeDiscount: null,
  type: "tops",
  categories: [],
  categorySlugs: [],
  audience: null,
  imageUrl: null,
  imageUrls: [],
  lowStock: false,
  status: "APPROVED",
  createdAt: "2026-10-01T00:00:00.000Z",
  sizes: [],
  sizeStandardId: null,
  isStretchable: null,
  isThrift: false,
  thriftConditionRating: null,
  thriftConditionNotes: null,
  isSoldOut: false,
};

const coveredMainPickupLocation = {
  id: "location-1",
  label: "Studio",
  contactName: "Studio Manager",
  contactPhone: "+9779812345678",
  address: "Jhamsikhel Road",
  landmark: null,
  locationId: "location-lalitpur",
  city: "Lalitpur",
  countryCode: "NP",
  latitude: null,
  longitude: null,
  openingNote: null,
  isDefault: true,
  isCoveredByOutfiqePickup: true,
};

const stubPickupLocations = (pickupLocations: (typeof coveredMainPickupLocation)[]) => {
  mswServer.use(
    http.get("/api/logistics/brand/pickup-locations", () =>
      HttpResponse.json({ success: true, message: "ok", data: { pickupLocations } }),
    ),
  );
};

const stubUnlabelledCount = (unlabelledCount: number) => {
  mswServer.use(
    http.get("/api/products/mine/audience-summary", () =>
      HttpResponse.json({ success: true, message: "ok", data: { unlabelledCount } }),
    ),
  );
};

const stubBusinessDetails = (verification: { status: string } | null) => {
  mswServer.use(
    http.get("/api/brand-compliance/me", () =>
      HttpResponse.json({ success: true, message: "ok", data: { verification } }),
    ),
  );
};

beforeEach(() => {
  vi.mocked(useAuth).mockReturnValue({
    isAuthenticated: true,
    isBrandOwner: true,
    state: { user: { id: "user-1" } },
  } as ReturnType<typeof useAuth>);
  stubPickupLocations([coveredMainPickupLocation]);
  stubBusinessDetails({ status: "SUBMITTED" });
  stubUnlabelledCount(0);
});

describe("ProductsSection", () => {
  it("shows a retry-capable error instead of a silent empty grid when the fetch fails", async () => {
    stubList(500, { success: false, message: "Server exploded", code: "INTERNAL_ERROR" });
    renderSection();

    expect(await screen.findByText(/couldn.t load your products/i)).toBeInTheDocument();
    expect(
      screen.queryByText("Nothing listed yet — add your first piece."),
    ).not.toBeInTheDocument();

    stubList(200, { success: true, message: "ok", data: { products: [], nextCursor: null } });
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByText("Nothing listed yet — add your first piece."),
    ).toBeInTheDocument();
  });

  it("links each card to the owner's product page and offers its actions", async () => {
    stubList(200, {
      success: true,
      message: "ok",
      data: { products: [listedProduct], nextCursor: null },
    });
    renderSection();

    expect(await screen.findByRole("link", { name: /Linen Shirt/ })).toHaveAttribute(
      "href",
      "/products/product-1",
    );
    await userEvent.click(screen.getByRole("button", { name: "Product options for Linen Shirt" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Delete" }));

    expect(screen.getByRole("dialog")).toHaveTextContent("This product is live.");
  });

  it("lets the owner label products that don't say who they're for", async () => {
    const labelled: unknown[] = [];
    let remainingProducts = [listedProduct];
    mswServer.use(
      http.get("/api/products/mine", () =>
        HttpResponse.json({
          success: true,
          message: "ok",
          data: { products: remainingProducts, nextCursor: null },
        }),
      ),
      http.get("/api/products/mine/audience-summary", () =>
        HttpResponse.json({
          success: true,
          message: "ok",
          data: { unlabelledCount: remainingProducts.length },
        }),
      ),
      http.patch("/api/products/mine/audience", async ({ request }) => {
        labelled.push(await request.json());
        remainingProducts = [];
        return HttpResponse.json({ success: true, message: "ok", data: { updatedCount: 1 } });
      }),
    );
    renderSection();

    await userEvent.click(await screen.findByRole("button", { name: "Label products" }));
    await userEvent.click(await screen.findByRole("checkbox", { name: "Linen Shirt" }));
    await userEvent.click(screen.getByRole("button", { name: "Women" }));

    expect(await screen.findByText("All done. Every product says who it's for.")).toBeVisible();
    expect(labelled).toEqual([{ productIds: ["product-1"], audience: "WOMEN" }]);
  });

  it("shows the empty state when the fetch succeeds with zero products", async () => {
    stubList(200, { success: true, message: "ok", data: { products: [], nextCursor: null } });
    renderSection();

    expect(
      await screen.findByText("Nothing listed yet — add your first piece."),
    ).toBeInTheDocument();
  });

  it("lets a brand whose main pickup location is in a pickup area add products", async () => {
    stubList(200, { success: true, message: "ok", data: { products: [], nextCursor: null } });
    renderSection();

    expect(
      await screen.findByText("Nothing listed yet — add your first piece."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add product" })).toBeEnabled();
    expect(screen.queryByText(/Outfiqe picks up and delivers every order/)).not.toBeInTheDocument();
  });

  it.each([
    [null, "Add your business details before adding a product."],
    [
      { status: "REJECTED" },
      "Your business details were sent back. Update them before adding a product.",
    ],
  ])("blocks adding products while business details are %o", async (verification, message) => {
    stubBusinessDetails(verification);
    stubList(200, { success: true, message: "ok", data: { products: [], nextCursor: null } });
    renderSection();

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add product" })).toBeDisabled();
    expect(await screen.findByRole("button", { name: "Add a product" })).toBeDisabled();
    expect(screen.getByRole("link", { name: "Open business details" })).toHaveAttribute(
      "href",
      "/compliance",
    );
  });

  it("blocks adding products until the main pickup location is in a pickup area", async () => {
    stubPickupLocations([{ ...coveredMainPickupLocation, isCoveredByOutfiqePickup: false }]);
    stubList(200, { success: true, message: "ok", data: { products: [], nextCursor: null } });
    renderSection();

    expect(
      await screen.findByText(/Outfiqe picks up and delivers every order/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add product" })).toBeDisabled();
    expect(screen.getByRole("link", { name: "Set up pickup location" })).toHaveAttribute(
      "href",
      "/pickup-locations",
    );
  });
});
