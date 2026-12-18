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
