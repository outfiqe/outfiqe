import {
  API_BASE,
  mockBrandWorkspace,
  respondWithData,
  respondWithError,
} from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { BrandProductsPage } from "./BrandProductsPage";

const uploadWithPipelineMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/uploadsApi", () => ({
  uploadsApi: { uploadWithPipeline: uploadWithPipelineMock },
}));

const PRODUCTS_URL = `${API_BASE}/products/mine`;

const buildProduct = (overrides: Record<string, unknown> = {}) => ({
  id: "p-1",
  name: "Linen shirt",
  price: 2500,
  effectivePrice: 2500,
  imageUrl: "https://img.test/a.jpg",
  imageUrls: ["https://img.test/a.jpg"],
  lowStock: false,
  isSoldOut: false,
  status: "APPROVED",
  sizes: [
    { id: "s-m", label: "M", stock: 4 },
    { id: "s-l", label: "L", stock: 2 },
  ],
  description: "Soft linen",
  material: "Linen",
  countryOfOrigin: "Nepal",
  careInstructions: null,
  warrantyTerms: null,
  manufacturerName: null,
  ...overrides,
});

const serveProducts = (products: unknown[], nextCursor: string | null = null) =>
  mswServer.use(http.get(PRODUCTS_URL, () => respondWithData({ products, nextCursor })));

const FULL_ACCESS = ["products:view", "products:edit", "prices:manage", "stock:manage"];

describe("BrandProductsPage", () => {
  it("lists the brand's products with price, stock and status", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildProduct({ effectivePrice: 2000 })]);
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    const row = (await screen.findByText("Linen shirt")).closest("tr") as HTMLElement;
    expect(within(row).getByText("Rs. 2,000")).toBeInTheDocument();
    expect(within(row).getByText("6")).toBeInTheDocument();
    expect(within(row).getByText("Live")).toBeInTheDocument();
  });

  it("sends the search text to the API", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    const searches: (string | null)[] = [];
    mswServer.use(
      http.get(PRODUCTS_URL, ({ request }) => {
        searches.push(new URL(request.url).searchParams.get("search"));
        return respondWithData({ products: [], nextCursor: null });
      }),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await userEvent.type(await screen.findByRole("textbox", { name: "Search products" }), "linen");

    await waitFor(() => expect(searches).toContain("linen"));
  });

  it("shows an empty line, naming the search when there is one", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([]);
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    expect(await screen.findByText(/No products yet/)).toBeInTheDocument();
  });

  it("shows an error banner instead of an empty table when the list fails", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    mswServer.use(
      http.get(PRODUCTS_URL, () =>
        HttpResponse.json({ success: false, message: "Products are down." }, { status: 500 }),
      ),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    expect(await screen.findByText("Products are down.")).toBeInTheDocument();
    expect(screen.queryByText(/No products yet/)).not.toBeInTheDocument();
  });

  it("loads the next page on request", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    mswServer.use(
      http.get(PRODUCTS_URL, ({ request }) => {
        const isSecondPage = new URL(request.url).searchParams.get("cursor") === "c-1";
        return respondWithData(
          isSecondPage
            ? { products: [buildProduct({ id: "p-2", name: "Wool scarf" })], nextCursor: null }
            : { products: [buildProduct()], nextCursor: "c-1" },
        );
      }),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await userEvent.click(await screen.findByRole("button", { name: "Load more" }));

    expect(await screen.findByText("Wool scarf")).toBeInTheDocument();
    expect(screen.getByText("Linen shirt")).toBeInTheDocument();
  });

  it("hides the edit and stock buttons from a view-only role", async () => {
    mockBrandWorkspace({ permissionKeys: ["products:view"] });
    serveProducts([buildProduct()]);
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await screen.findByText("Linen shirt");

    expect(screen.queryByRole("button", { name: /^Edit/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Adjust stock/ })).not.toBeInTheDocument();
  });

  it("keeps the price read-only for a role without price permission and omits it from the update", async () => {
    mockBrandWorkspace({ permissionKeys: ["products:view", "products:edit"] });
    serveProducts([buildProduct()]);
    const updates: unknown[] = [];
    mswServer.use(
      http.patch(`${API_BASE}/products/p-1`, async ({ request }) => {
        updates.push(await request.json());
        return respondWithData(buildProduct({ name: "Linen shirt v2" }));
      }),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await userEvent.click(await screen.findByRole("button", { name: "Edit Linen shirt" }));
    expect(screen.getByLabelText("Price (Rs.)")).toHaveAttribute("readonly");
    expect(screen.getByText("Your role can't change prices.")).toBeInTheDocument();

    const nameInput = screen.getByLabelText("Name");
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, "Linen shirt v2");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(updates).toEqual([{ name: "Linen shirt v2" }]));
  });

  it("sends a changed price when the role may manage prices", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildProduct()]);
    const updates: unknown[] = [];
    mswServer.use(
      http.patch(`${API_BASE}/products/p-1`, async ({ request }) => {
        updates.push(await request.json());
        return respondWithData(buildProduct({ price: 3000 }));
      }),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await userEvent.click(await screen.findByRole("button", { name: "Edit Linen shirt" }));
    const priceInput = screen.getByLabelText("Price (Rs.)");
    expect(priceInput).not.toHaveAttribute("readonly");
    await userEvent.clear(priceInput);
    await userEvent.type(priceInput, "3000");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(updates).toEqual([{ price: 3000 }]));
  });

  it("sends only the new photo's asset id and keeps the existing photos without one", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildProduct()]);
    uploadWithPipelineMock.mockResolvedValue([
      { url: "https://img.test/new.jpg", assetId: "asset-7" },
    ]);
    const updates: unknown[] = [];
    mswServer.use(
      http.patch(`${API_BASE}/products/p-1`, async ({ request }) => {
        updates.push(await request.json());
        return respondWithData(buildProduct());
      }),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await userEvent.click(await screen.findByRole("button", { name: "Edit Linen shirt" }));
    await userEvent.upload(
      screen.getByLabelText("Choose a product photo"),
      new File(["x"], "new.jpg", { type: "image/jpeg" }),
    );
    expect(await screen.findByRole("img", { name: "Product photo 2" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(updates).toEqual([
        {
          imageUrls: ["https://img.test/a.jpg", "https://img.test/new.jpg"],
          imageAssetIds: [null, "asset-7"],
        },
      ]),
    );
  });

  it("lets a photo be removed before saving", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([
      buildProduct({ imageUrls: ["https://img.test/a.jpg", "https://img.test/b.jpg"] }),
    ]);
    const updates: unknown[] = [];
    mswServer.use(
      http.patch(`${API_BASE}/products/p-1`, async ({ request }) => {
        updates.push(await request.json());
        return respondWithData(buildProduct());
      }),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await userEvent.click(await screen.findByRole("button", { name: "Edit Linen shirt" }));
    await userEvent.click(screen.getByRole("button", { name: "Remove photo 1" }));
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(updates).toEqual([{ imageUrls: ["https://img.test/b.jpg"], imageAssetIds: [null] }]),
    );
  });

  it("shows the API's message when an update is refused", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildProduct()]);
    mswServer.use(
      http.patch(`${API_BASE}/products/p-1`, () =>
        respondWithError("BRAND_PERMISSION_DENIED", "Nope"),
      ),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await userEvent.click(await screen.findByRole("button", { name: "Edit Linen shirt" }));
    const nameInput = screen.getByLabelText("Name");
    await userEvent.type(nameInput, "!");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Your role doesn't allow you to do this.")).toBeInTheDocument();
  });

  it("validates the name before sending anything", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildProduct()]);
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await userEvent.click(await screen.findByRole("button", { name: "Edit Linen shirt" }));
    await userEvent.clear(screen.getByLabelText("Name"));
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Enter a product name")).toBeInTheDocument();
  });

  it("adjusts stock by the difference from the current level", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildProduct()]);
    const adjustments: unknown[] = [];
    mswServer.use(
      http.patch(`${API_BASE}/products/p-1/stock`, async ({ request }) => {
        adjustments.push(await request.json());
        return respondWithData([{ id: "s-m", label: "M", stock: 9 }]);
      }),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await userEvent.click(
      await screen.findByRole("button", { name: "Adjust stock for Linen shirt" }),
    );
    const mediumStock = screen.getByLabelText("Size M");
    await userEvent.clear(mediumStock);
    await userEvent.type(mediumStock, "9");
    await userEvent.click(screen.getByRole("button", { name: "Save stock" }));

    await waitFor(() =>
      expect(adjustments).toEqual([{ adjustments: [{ sizeId: "s-m", delta: 5 }] }]),
    );
  });

  it("keeps stock saving disabled until something changed", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildProduct()]);
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await userEvent.click(
      await screen.findByRole("button", { name: "Adjust stock for Linen shirt" }),
    );

    expect(screen.getByRole("button", { name: "Save stock" })).toBeDisabled();
  });

  it("says so when the role cannot view products", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view"] });
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    expect(
      await screen.findByRole("heading", { name: "You don't have access to this page" }),
    ).toBeInTheDocument();
  });
});
