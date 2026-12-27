import { Toaster } from "@outfiqe/design-system";
import { mswServer } from "@test/integration/msw/server";
import { createQueryClientWrapper } from "@test/integration/queryClientWrapper";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/features/auth";

import { DiscountsSection } from "./DiscountsSection";

vi.mock("@/features/auth", () => ({ useAuth: vi.fn() }));

const PRODUCTS_URL = "/api/products/mine";
const DISCOUNT_URL = "/api/products/product-1/discount";

const okJson = (data: unknown) => HttpResponse.json({ success: true, message: "ok", data });

const activeDiscount = {
  id: "discount-1",
  discountType: "PERCENT",
  percentBasisPoints: 1000,
  fixedAmount: null,
  startsAt: "2026-10-01T00:00:00.000Z",
  endsAt: null,
};

const product = (overrides: Record<string, unknown> = {}) => ({
  id: "product-1",
  name: "Linen Shirt",
  price: 2000,
  effectivePrice: 1800,
  activeDiscount,
  type: "tops",
  categories: [],
  categorySlugs: [],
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
  ...overrides,
});

const stubProducts = (products: ReturnType<typeof product>[]) =>
  mswServer.use(http.get(PRODUCTS_URL, () => okJson({ products, nextCursor: null })));

const renderSection = () =>
  render(
    <>
      <DiscountsSection />
      <Toaster />
    </>,
    { wrapper: createQueryClientWrapper() },
  );

beforeEach(() => {
  vi.mocked(useAuth).mockReturnValue({ isAuthenticated: true } as ReturnType<typeof useAuth>);
});

describe("DiscountsSection", () => {
  it("links each product to its detail and offers to start or change a sale", async () => {
    stubProducts([
      product(),
      product({ id: "product-2", name: "Wool Cap", activeDiscount: null, effectivePrice: 2000 }),
    ]);
    renderSection();

    expect(await screen.findByRole("link", { name: /Linen Shirt/ })).toHaveAttribute(
      "href",
      "/products/product-1",
    );
    expect(screen.getByRole("button", { name: "Edit sale for Linen Shirt" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start sale for Wool Cap" })).toBeInTheDocument();
  });

  it("prefills the running sale when it is edited", async () => {
    let updatedBody: unknown;
    stubProducts([product()]);
    mswServer.use(
      http.patch(DISCOUNT_URL, async ({ request }) => {
        updatedBody = await request.json();
        return okJson(activeDiscount);
      }),
    );
    renderSection();

    await userEvent.click(await screen.findByRole("button", { name: "Edit sale for Linen Shirt" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Percent off")).toHaveValue(10);
    await userEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(updatedBody).toEqual({
        discountType: "PERCENT",
        percentBasisPoints: 1000,
        endsAt: null,
      }),
    );
  });

  it("removes a sale after it is confirmed", async () => {
    let wasRemoved = false;
    stubProducts([product()]);
    mswServer.use(
      http.delete(DISCOUNT_URL, () => {
        wasRemoved = true;
        return okJson(null);
      }),
    );
    renderSection();

    await userEvent.click(
      await screen.findByRole("button", { name: "Remove sale for Linen Shirt" }),
    );
    expect(wasRemoved).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "Remove sale" }));

    await waitFor(() => expect(wasRemoved).toBe(true));
    expect((await screen.findAllByText("Discount removed")).length).toBeGreaterThan(0);
  });

  it("treats a sale that is already gone as removed", async () => {
    stubProducts([product()]);
    mswServer.use(
      http.delete(DISCOUNT_URL, () =>
        HttpResponse.json(
          { success: false, message: "No active discount.", code: "DISCOUNT_NOT_FOUND" },
          { status: 404 },
        ),
      ),
    );
    renderSection();

    await userEvent.click(
      await screen.findByRole("button", { name: "Remove sale for Linen Shirt" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Remove sale" }));

    expect((await screen.findAllByText("Discount removed")).length).toBeGreaterThan(0);
  });

  it("says there is nothing to discount, and says when a search finds nothing", async () => {
    stubProducts([]);
    renderSection();

    expect(await screen.findByText("No products to put on sale yet.")).toBeInTheDocument();
    await userEvent.type(screen.getByPlaceholderText("Search products"), "cap");

    expect(await screen.findByText('No products match "cap".')).toBeInTheDocument();
  });

  it("shows the reason when the products can't be loaded", async () => {
    mswServer.use(
      http.get(PRODUCTS_URL, () =>
        HttpResponse.json({ success: false, message: "Server error" }, { status: 500 }),
      ),
    );
    renderSection();

    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });
});
