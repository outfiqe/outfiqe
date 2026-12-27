import { Toaster } from "@outfiqe/design-system";
import { mswServer } from "@test/integration/msw/server";
import { createQueryClientWrapper } from "@test/integration/queryClientWrapper";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/features/auth";

import { BrandProductDetailSection } from "./BrandProductDetailSection";

const replace = vi.fn();

vi.mock("@/features/auth", () => ({ useAuth: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("./EditProductModal", () => ({
  EditProductModal: ({ product }: { product: { name: string } | null }) =>
    product ? <div role="dialog" aria-label={`Edit ${product.name}`} /> : null,
}));
vi.mock("./StockModal", () => ({ StockModal: () => null }));

const PRODUCT_URL = "/api/products/mine/product-1";

const okJson = (data: unknown) => HttpResponse.json({ success: true, message: "ok", data });

const product = (overrides: Record<string, unknown> = {}) => ({
  id: "product-1",
  name: "Linen Shirt",
  price: 2000,
  effectivePrice: 2000,
  activeDiscount: null,
  type: "tops",
  categories: ["Shirts"],
  categorySlugs: ["shirts"],
  imageUrl: null,
  imageUrls: [],
  lowStock: false,
  status: "APPROVED",
  createdAt: "2026-10-01T00:00:00.000Z",
  sizes: [{ id: "size-1", label: "M", stock: 4, fitRange: null }],
  sizeStandardId: null,
  isStretchable: null,
  isThrift: false,
  thriftConditionRating: null,
  thriftConditionNotes: null,
  isSoldOut: false,
  ...overrides,
});

const renderDetail = () =>
  render(
    <>
      <BrandProductDetailSection productId="product-1" />
      <Toaster />
    </>,
    { wrapper: createQueryClientWrapper() },
  );

beforeEach(() => {
  replace.mockClear();
  vi.mocked(useAuth).mockReturnValue({ isAuthenticated: true } as ReturnType<typeof useAuth>);
  mswServer.use(http.get(PRODUCT_URL, () => okJson(product())));
});

describe("BrandProductDetailSection", () => {
  it("shows the owner's view with a way back and a link to the live page", async () => {
    renderDetail();

    expect(await screen.findByRole("heading", { name: "Linen Shirt" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All products" })).toHaveAttribute("href", "/products");
    expect(screen.getByRole("link", { name: "View product page" })).toHaveAttribute(
      "href",
      "/product/product-1",
    );
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("dialog", { name: "Edit Linen Shirt" })).toBeInTheDocument();
  });

  it("has no public page link while the product is not live", async () => {
    mswServer.use(http.get(PRODUCT_URL, () => okJson(product({ status: "PENDING" }))));
    renderDetail();

    expect(await screen.findByRole("heading", { name: "Linen Shirt" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "View product page" })).not.toBeInTheDocument();
  });

  it("goes back to the list after deleting", async () => {
    let wasDeleted = false;
    mswServer.use(
      http.delete("/api/products/product-1", () => {
        wasDeleted = true;
        return okJson(null);
      }),
    );
    renderDetail();

    await userEvent.click(await screen.findByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/products"));
    expect(wasDeleted).toBe(true);
  });

  it("says when the product is not this brand's", async () => {
    mswServer.use(
      http.get(PRODUCT_URL, () =>
        HttpResponse.json({ success: false, message: "Product not found." }, { status: 404 }),
      ),
    );
    renderDetail();

    expect(await screen.findByText(/couldn't find this product/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("offers a retry when loading fails", async () => {
    mswServer.use(
      http.get(PRODUCT_URL, () =>
        HttpResponse.json({ success: false, message: "Server error" }, { status: 500 }),
      ),
    );
    renderDetail();

    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
