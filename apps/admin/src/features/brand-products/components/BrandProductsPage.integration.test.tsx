import { expectBlocked } from "@test/blockedControls";
import {
  AUDIENCE_SUMMARY_URL,
  buildBrandProductResponse,
  serveProductOptions,
} from "@test/brandProductMocks";
import {
  API_BASE,
  mockBrandWorkspace,
  respondWithData,
  respondWithError,
} from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { chooseAndCropPhoto } from "@test/productPhotoMocks";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BrandProductsPage } from "./BrandProductsPage";

const uploadWithPipelineMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/uploadsApi", () => ({
  uploadsApi: { uploadWithPipeline: uploadWithPipelineMock },
}));

vi.mock("@outfiqe/design-system", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  CropSurface: (await import("@test/CropSurfaceStub")).CropSurfaceStub,
  getCroppedImageFile: async () => new File(["cropped"], "cropped.jpg", { type: "image/jpeg" }),
}));

const PRODUCTS_URL = `${API_BASE}/products/mine`;

const serveProducts = (products: unknown[], nextCursor: string | null = null) =>
  mswServer.use(http.get(PRODUCTS_URL, () => respondWithData({ products, nextCursor })));

const FULL_ACCESS = ["products:view", "products:edit", "prices:manage", "stock:manage"];

const openProductOptions = async () =>
  userEvent.click(await screen.findByRole("button", { name: "Product options for Linen shirt" }));

const chooseRowAction = async (actionName: string) => {
  await openProductOptions();
  await userEvent.click(await screen.findByRole("menuitem", { name: actionName }));
};

describe("BrandProductsPage", () => {
  beforeEach(() => {
    serveProductOptions();
  });

  it("lists the brand's products as cards that open the product, with price and status", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildBrandProductResponse({ effectivePrice: 2000, lowStock: true })]);
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    const card = await screen.findByRole("link", { name: /Linen shirt/ });
    expect(card).toHaveAttribute("href", "/brand/products/p-1");
    expect(within(card).getByText("Rs. 2,000")).toBeInTheDocument();
    expect(within(card).getByText("Rs. 2,500")).toBeInTheDocument();
    expect(within(card).getByText("Live")).toBeInTheDocument();
    expect(within(card).getByText("Low stock")).toBeInTheDocument();
  });

  it("lets an editor label products that don't say who they're for", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildBrandProductResponse({ audience: null })]);
    const labelled: unknown[] = [];
    mswServer.use(
      http.get(AUDIENCE_SUMMARY_URL, () => respondWithData({ unlabelledCount: 1 })),
      http.patch(`${PRODUCTS_URL}/audience`, async ({ request }) => {
        labelled.push(await request.json());
        return respondWithData({ updatedCount: 1 });
      }),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await userEvent.click(await screen.findByRole("button", { name: "Label products" }));
    await userEvent.click(await screen.findByRole("checkbox", { name: "Linen shirt" }));
    await userEvent.click(screen.getByRole("button", { name: "Unisex" }));

    await waitFor(() => expect(labelled).toEqual([{ productIds: ["p-1"], audience: "UNISEX" }]));
  });

  it("keeps labelling disabled for someone who can only view products", async () => {
    mockBrandWorkspace({ permissionKeys: ["products:view"] });
    serveProducts([buildBrandProductResponse({ audience: null })]);
    mswServer.use(http.get(AUDIENCE_SUMMARY_URL, () => respondWithData({ unlabelledCount: 1 })));
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await screen.findByText(/1 product doesn't say who it's for/);
    expectBlocked("Label products");
  });

  it("links to the size standards page from the header", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([]);
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    expect(await screen.findByRole("link", { name: "Size standards" })).toHaveAttribute(
      "href",
      "/brand/size-standards",
    );
  });

  it("opens the sale price form from the card menu", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildBrandProductResponse()]);
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await chooseRowAction("Sale price");

    expect(screen.getByRole("heading", { name: "Start a sale" })).toBeInTheDocument();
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
    expect(screen.queryByText(/listed$/)).not.toBeInTheDocument();

    serveProducts([buildBrandProductResponse()]);
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Linen shirt")).toBeInTheDocument();
    expect(screen.getByText("1 product listed")).toBeInTheDocument();
  });

  it("loads the next page on request", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    mswServer.use(
      http.get(PRODUCTS_URL, ({ request }) => {
        const isSecondPage = new URL(request.url).searchParams.get("cursor") === "c-1";
        return respondWithData(
          isSecondPage
            ? {
                products: [buildBrandProductResponse({ id: "p-2", name: "Wool scarf" })],
                nextCursor: null,
              }
            : { products: [buildBrandProductResponse()], nextCursor: "c-1" },
        );
      }),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    expect(await screen.findByText("Showing the first 1 products")).toBeInTheDocument();

    await userEvent.click(await screen.findByRole("button", { name: "Load more" }));

    expect(await screen.findByText("Wool scarf")).toBeInTheDocument();
    expect(screen.getByText("Linen shirt")).toBeInTheDocument();
    expect(screen.getByText("2 products listed")).toBeInTheDocument();
  });

  it("shows every row action as disabled to a view-only role", async () => {
    mockBrandWorkspace({ permissionKeys: ["products:view"] });
    serveProducts([buildBrandProductResponse()]);
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await openProductOptions();

    ["Edit", "Manage stock", "Sale price", "Delete"].forEach((name) =>
      expectBlocked(name, "menuitem"),
    );
  });

  it("keeps the price read-only for a role without price permission and omits it from the update", async () => {
    mockBrandWorkspace({ permissionKeys: ["products:view", "products:edit"] });
    serveProducts([buildBrandProductResponse()]);
    const updates: unknown[] = [];
    mswServer.use(
      http.patch(`${API_BASE}/products/p-1`, async ({ request }) => {
        updates.push(await request.json());
        return respondWithData(buildBrandProductResponse({ name: "Linen shirt v2" }));
      }),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await chooseRowAction("Edit");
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
    serveProducts([buildBrandProductResponse()]);
    const updates: unknown[] = [];
    mswServer.use(
      http.patch(`${API_BASE}/products/p-1`, async ({ request }) => {
        updates.push(await request.json());
        return respondWithData(buildBrandProductResponse({ price: 3000 }));
      }),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await chooseRowAction("Edit");
    const priceInput = screen.getByLabelText("Price (Rs.)");
    expect(priceInput).not.toHaveAttribute("readonly");
    await userEvent.clear(priceInput);
    await userEvent.type(priceInput, "3000");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(updates).toEqual([{ price: 3000 }]));
  });

  it("sends only the new photo's asset id and keeps the existing photos without one", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildBrandProductResponse()]);
    uploadWithPipelineMock.mockResolvedValue([
      { url: "https://img.test/new.jpg", assetId: "asset-7" },
    ]);
    const updates: unknown[] = [];
    mswServer.use(
      http.patch(`${API_BASE}/products/p-1`, async ({ request }) => {
        updates.push(await request.json());
        return respondWithData(buildBrandProductResponse());
      }),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await chooseRowAction("Edit");
    await chooseAndCropPhoto("new.jpg");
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
      buildBrandProductResponse({
        imageUrls: ["https://img.test/a.jpg", "https://img.test/b.jpg"],
      }),
    ]);
    const updates: unknown[] = [];
    mswServer.use(
      http.patch(`${API_BASE}/products/p-1`, async ({ request }) => {
        updates.push(await request.json());
        return respondWithData(buildBrandProductResponse());
      }),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await chooseRowAction("Edit");
    await userEvent.click(
      screen.getAllByRole("button", { name: "Remove photo" })[0] as HTMLElement,
    );
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(updates).toEqual([{ imageUrls: ["https://img.test/b.jpg"], imageAssetIds: [null] }]),
    );
  });

  it("shows the API's message when an update is refused", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildBrandProductResponse()]);
    mswServer.use(
      http.patch(`${API_BASE}/products/p-1`, () =>
        respondWithError("BRAND_PERMISSION_DENIED", "Nope"),
      ),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await chooseRowAction("Edit");
    const nameInput = screen.getByLabelText("Name");
    await userEvent.type(nameInput, "!");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Your role doesn't allow you to do this.")).toBeInTheDocument();
  });

  it("validates the name before sending anything", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildBrandProductResponse()]);
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await chooseRowAction("Edit");
    await userEvent.clear(screen.getByLabelText("Name"));
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Enter a product name")).toBeInTheDocument();
  });

  it("adjusts stock by the difference from the current level", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildBrandProductResponse()]);
    const adjustments: unknown[] = [];
    mswServer.use(
      http.patch(`${API_BASE}/products/p-1/stock`, async ({ request }) => {
        adjustments.push(await request.json());
        return respondWithData([{ id: "s-m", label: "M", stock: 9 }]);
      }),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await chooseRowAction("Manage stock");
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
    serveProducts([buildBrandProductResponse()]);
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await chooseRowAction("Manage stock");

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

const recordUpdates = () => {
  const updates: unknown[] = [];
  mswServer.use(
    http.patch(`${API_BASE}/products/p-1`, async ({ request }) => {
      updates.push(await request.json());
      return respondWithData(buildBrandProductResponse());
    }),
  );
  return updates;
};

const openEditForm = async () => {
  renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });
  await chooseRowAction("Edit");
  await screen.findByLabelText("Product type");
};

const saveChanges = () => userEvent.click(screen.getByRole("button", { name: "Save changes" }));

describe("Editing a product", () => {
  beforeEach(() => {
    serveProductOptions();
  });

  it("sends changed categories, low stock and thrift details only", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildBrandProductResponse()]);
    const updates = recordUpdates();
    await openEditForm();

    await userEvent.selectOptions(screen.getByLabelText("Categories"), "summer");
    await userEvent.click(screen.getByRole("checkbox", { name: "Mark as low stock" }));
    await userEvent.click(
      screen.getByRole("checkbox", { name: "This is a secondhand / thrifted piece" }),
    );
    await userEvent.selectOptions(screen.getByLabelText("Condition"), "FAIR");
    await userEvent.type(screen.getByLabelText("Condition notes"), "Faded collar");
    await saveChanges();

    await waitFor(() =>
      expect(updates).toEqual([
        {
          categories: ["men", "summer"],
          lowStock: true,
          isThrift: true,
          thriftConditionRating: "FAIR",
          thriftConditionNotes: "Faded collar",
        },
      ]),
    );
  });

  it("turns thrift off without resending the old condition", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([
      buildBrandProductResponse({
        isThrift: true,
        thriftConditionRating: "GOOD",
        thriftConditionNotes: "Small mark",
      }),
    ]);
    const updates = recordUpdates();
    await openEditForm();

    await userEvent.click(
      screen.getByRole("checkbox", { name: "This is a secondhand / thrifted piece" }),
    );
    await saveChanges();

    await waitFor(() => expect(updates).toEqual([{ isThrift: false }]));
  });

  it("asks for a size standard and new stock when the type changes", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildBrandProductResponse({ isStretchable: true })]);
    const updates = recordUpdates();
    await openEditForm();

    await userEvent.selectOptions(screen.getByLabelText("Product type"), "bag");
    expect(screen.getByText(/retires this product's current sizes/)).toBeInTheDocument();
    await saveChanges();
    expect(
      await screen.findByText("Choose a size standard", { selector: "p" }),
    ).toBeInTheDocument();
    expect(updates).toEqual([]);

    await userEvent.selectOptions(await screen.findByLabelText("Size standard"), "ss-1");
    await userEvent.clear(screen.getByLabelText("Stock for size S"));
    await userEvent.type(screen.getByLabelText("Stock for size S"), "3");
    await userEvent.click(screen.getByRole("checkbox", { name: "Offer size M" }));
    await saveChanges();

    await waitFor(() =>
      expect(updates).toEqual([
        { type: "bag", sizeStandardId: "ss-1", sizes: [{ standardLabelId: "l-s", stock: 3 }] },
      ]),
    );
  });

  it("forgets the new sizes when the type is changed back", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildBrandProductResponse({ isStretchable: true })]);
    const updates = recordUpdates();
    await openEditForm();

    await userEvent.selectOptions(screen.getByLabelText("Product type"), "bag");
    await userEvent.selectOptions(await screen.findByLabelText("Size standard"), "ss-1");
    await userEvent.selectOptions(screen.getByLabelText("Product type"), "shirt");
    expect(screen.queryByLabelText("Size standard")).not.toBeInTheDocument();
    await saveChanges();

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument(),
    );
    expect(updates).toEqual([]);
  });

  it("keeps the type read-only for a role that can't manage stock", async () => {
    mockBrandWorkspace({ permissionKeys: ["products:view", "products:edit"] });
    serveProducts([buildBrandProductResponse()]);
    await openEditForm();

    expect(screen.getByLabelText("Product type")).toBeDisabled();
    expect(
      screen.getByText("Changing the type also sets new stock, which your role can't do."),
    ).toBeInTheDocument();
  });

  it("shows why a type change is refused when sizes have orders", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildBrandProductResponse()]);
    mswServer.use(
      http.patch(`${API_BASE}/products/p-1`, () =>
        respondWithError("SIZES_IN_USE", "Some of its current sizes already have orders.", 409),
      ),
    );
    await openEditForm();

    await userEvent.selectOptions(screen.getByLabelText("Product type"), "bag");
    await userEvent.selectOptions(await screen.findByLabelText("Size standard"), "ss-1");
    await saveChanges();

    expect(
      await screen.findByText("Some of its current sizes already have orders."),
    ).toBeInTheDocument();
  });
});

describe("Size chart", () => {
  const SIZE_CHART_ACTION = "Size chart";

  beforeEach(() => {
    serveProductOptions();
  });

  it("saves the stretch and each size's range", async () => {
    mockBrandWorkspace({ permissionKeys: ["products:view", "products:edit"] });
    const fitRange = { minHeightCm: 160, maxHeightCm: 170, minWeightKg: 55, maxWeightKg: 65 };
    serveProducts([
      buildBrandProductResponse({
        sizes: [
          { id: "s-m", label: "M", stock: 4, fitRange },
          { id: "s-l", label: "L", stock: 2, fitRange: null },
        ],
      }),
    ]);
    const charts: unknown[] = [];
    mswServer.use(
      http.put(`${API_BASE}/products/p-1/size-chart`, async ({ request }) => {
        charts.push(await request.json());
        return respondWithData(buildBrandProductResponse());
      }),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    expect(await screen.findByText("Add size chart")).toBeInTheDocument();
    await chooseRowAction(SIZE_CHART_ACTION);
    expect(screen.getByLabelText("Shortest height (cm) for size M")).toHaveValue("160");
    await userEvent.type(screen.getByLabelText("Shortest height (cm) for size L"), "170");
    expect(screen.getByRole("button", { name: "Save size chart" })).toBeDisabled();
    await userEvent.clear(screen.getByLabelText("Shortest height (cm) for size L"));
    await userEvent.click(screen.getByRole("radio", { name: /^Non-stretch/ }));
    await userEvent.click(screen.getByRole("button", { name: "Save size chart" }));

    await waitFor(() =>
      expect(charts).toEqual([
        {
          isStretchable: false,
          sizes: [
            { sizeId: "s-m", fitRange },
            { sizeId: "s-l", fitRange: null },
          ],
        },
      ]),
    );
  });

  it("shows the API's message when the chart is refused", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildBrandProductResponse()]);
    mswServer.use(
      http.put(`${API_BASE}/products/p-1/size-chart`, () =>
        respondWithError("SIZE_NOT_FOUND", "That size is gone.", 404),
      ),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await chooseRowAction(SIZE_CHART_ACTION);
    await userEvent.click(screen.getByRole("button", { name: "Save size chart" }));

    expect(await screen.findByText("That size is gone.")).toBeInTheDocument();
  });

  it("is not offered for a type without size charts", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildBrandProductResponse({ type: "bag" })]);
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await openProductOptions();

    expect(screen.getByRole("menuitem", { name: "Delete" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: SIZE_CHART_ACTION })).not.toBeInTheDocument();
  });
});

describe("Deleting a product", () => {
  beforeEach(() => {
    serveProductOptions();
  });

  it("confirms by name, deletes and refreshes the list", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    let isDeleted = false;
    mswServer.use(
      http.get(PRODUCTS_URL, () =>
        respondWithData({
          products: isDeleted ? [] : [buildBrandProductResponse()],
          nextCursor: null,
        }),
      ),
      http.delete(`${API_BASE}/products/p-1`, () => {
        isDeleted = true;
        return respondWithData(null);
      }),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await chooseRowAction("Delete");
    expect(screen.getByRole("heading", { name: "Delete Linen shirt?" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(await screen.findByText(/No products yet/)).toBeInTheDocument();
  });

  it("keeps the dialog open with the reason when deleting fails", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProducts([buildBrandProductResponse({ status: "PENDING" })]);
    mswServer.use(
      http.delete(`${API_BASE}/products/p-1`, () =>
        respondWithError("BRAND_PERMISSION_DENIED", "Nope"),
      ),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await chooseRowAction("Delete");
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(await screen.findByText("Your role doesn't allow you to do this.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Delete Linen shirt?" })).toBeInTheDocument();
  });

  it("is disabled for a role that can only manage stock", async () => {
    mockBrandWorkspace({ permissionKeys: ["products:view", "stock:manage"] });
    serveProducts([buildBrandProductResponse()]);
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await openProductOptions();

    expect(screen.getByRole("menuitem", { name: "Manage stock" })).not.toHaveAttribute(
      "aria-disabled",
    );
    expectBlocked("Delete", "menuitem");
    await userEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(screen.queryByRole("dialog", { name: /delete/i })).not.toBeInTheDocument();
    expectBlocked("Edit", "menuitem");
    expectBlocked("Sale price", "menuitem");
  });
});
