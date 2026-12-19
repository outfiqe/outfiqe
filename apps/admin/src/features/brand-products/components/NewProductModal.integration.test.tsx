import {
  API_BASE,
  mockBrandWorkspace,
  respondWithData,
  respondWithError,
} from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { BrandProductsPage } from "./BrandProductsPage";

const uploadWithPipelineMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/uploadsApi", () => ({
  uploadsApi: { uploadWithPipeline: uploadWithPipelineMock },
}));

const PRODUCTS_URL = `${API_BASE}/products/mine`;
const CREATE_URL = `${API_BASE}/products`;
const TYPES_URL = `${API_BASE}/product-types/assignable`;
const CATEGORIES_URL = `${API_BASE}/categories`;
const STANDARDS_URL = `${API_BASE}/size-standards`;
const CREATOR = ["products:view", "products:create"];

const sizeStandard = {
  id: "ss-1",
  name: "Tops",
  labels: [
    { id: "l-s", label: "S" },
    { id: "l-m", label: "M" },
  ],
};

const serveFormOptions = ({ standards = [sizeStandard] }: { standards?: unknown[] } = {}) =>
  mswServer.use(
    http.get(PRODUCTS_URL, () => respondWithData({ products: [], nextCursor: null })),
    http.get(TYPES_URL, () =>
      respondWithData([{ id: "t-1", slug: "shirt", label: "Shirt", supportsFitRanges: true }]),
    ),
    http.get(CATEGORIES_URL, () =>
      respondWithData([
        { id: "c-1", slug: "men", name: "Men", imageUrl: null, productCount: 3 },
        { id: "c-2", slug: "summer", name: "Summer", imageUrl: null, productCount: 1 },
      ]),
    ),
    http.get(STANDARDS_URL, () => respondWithData(standards)),
  );

const createdProduct = {
  id: "p-9",
  name: "Linen shirt",
  price: 2500,
  effectivePrice: 2500,
  imageUrl: null,
  imageUrls: [],
  lowStock: false,
  isSoldOut: false,
  status: "PENDING",
  sizes: [],
};

const openNewProductForm = async () => {
  renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });
  await userEvent.click(await screen.findByRole("button", { name: "New product" }));
  await screen.findByLabelText("Product type");
};

const fillRequiredFields = async () => {
  await userEvent.type(screen.getByLabelText("Name"), "Linen shirt");
  await userEvent.type(screen.getByLabelText("Price (Rs.)"), "2500");
  await userEvent.selectOptions(screen.getByLabelText("Product type"), "shirt");
  await userEvent.selectOptions(screen.getByLabelText("Categories"), "men");
  await userEvent.selectOptions(screen.getByLabelText("Size standard"), "ss-1");
};

describe("New product", () => {
  it("is offered only to roles that can create products", async () => {
    mockBrandWorkspace({ permissionKeys: ["products:view"] });
    serveFormOptions();
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    expect(await screen.findByText(/No products yet/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New product" })).not.toBeInTheDocument();
  });

  it("is not offered to a role that can only edit products", async () => {
    mockBrandWorkspace({ permissionKeys: ["products:view", "products:edit"] });
    serveFormOptions();
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    expect(await screen.findByText(/No products yet/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New product" })).not.toBeInTheDocument();
  });

  it("is offered to a role that can create products", async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR });
    serveFormOptions();
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    expect(await screen.findByRole("button", { name: "New product" })).toBeInTheDocument();
  });

  it("creates a product with its offered sizes, stock, details and uploaded photo", async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR });
    serveFormOptions();
    uploadWithPipelineMock.mockResolvedValue([
      { url: "https://img.test/new.jpg", assetId: "asset-7" },
    ]);
    const created: unknown[] = [];
    mswServer.use(
      http.post(CREATE_URL, async ({ request }) => {
        created.push(await request.json());
        return respondWithData(createdProduct, 201);
      }),
    );
    await openNewProductForm();

    await fillRequiredFields();
    await userEvent.clear(screen.getByLabelText("Stock for size S"));
    await userEvent.type(screen.getByLabelText("Stock for size S"), "5");
    await userEvent.click(screen.getByRole("checkbox", { name: "Offer size M" }));
    await userEvent.type(screen.getByLabelText("Material"), "Linen");
    await userEvent.type(screen.getByLabelText("Country of origin"), "Nepal");
    await userEvent.upload(
      screen.getByLabelText("Choose a product photo"),
      new File(["x"], "new.jpg", { type: "image/jpeg" }),
    );
    expect(await screen.findByRole("img", { name: "Product photo 1" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Add product" }));

    await waitFor(() =>
      expect(created).toEqual([
        {
          name: "Linen shirt",
          price: 2500,
          type: "shirt",
          categories: ["men"],
          sizeStandardId: "ss-1",
          sizes: [{ standardLabelId: "l-s", stock: 5 }],
          material: "Linen",
          countryOfOrigin: "Nepal",
          imageUrls: ["https://img.test/new.jpg"],
          imageAssetIds: ["asset-7"],
        },
      ]),
    );
  });

  it("asks for every required choice before calling the server", async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR });
    serveFormOptions();
    await openNewProductForm();

    await userEvent.click(screen.getByRole("button", { name: "Add product" }));

    expect(await screen.findByText("Enter a product name")).toBeInTheDocument();
    expect(screen.getByText("Choose a product type")).toBeInTheDocument();
    expect(screen.getByText("Choose at least one category")).toBeInTheDocument();
    expect(screen.getByLabelText("Size standard")).toHaveAttribute("aria-invalid", "true");
  });

  it("refuses a product with no size offered or a stock that is not a number", async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR });
    serveFormOptions();
    await openNewProductForm();
    await fillRequiredFields();

    await userEvent.clear(screen.getByLabelText("Stock for size S"));
    await userEvent.type(screen.getByLabelText("Stock for size S"), "x");
    await userEvent.click(screen.getByRole("button", { name: "Add product" }));
    expect(
      await screen.findByText("Use a whole number with no decimals or minus sign."),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole("checkbox", { name: "Offer size S" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Offer size M" }));
    await userEvent.click(screen.getByRole("button", { name: "Add product" }));
    expect(await screen.findByText("Offer at least one size")).toBeInTheDocument();
  });

  it("sends people without a size standard to create one first", async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR });
    serveFormOptions({ standards: [] });
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await userEvent.click(await screen.findByRole("button", { name: "New product" }));

    expect(await screen.findByText(/You need a size standard/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create one" })).toHaveAttribute(
      "href",
      "/brand/size-standards",
    );
    expect(screen.getByRole("button", { name: "Add product" })).toBeDisabled();
  });

  it("shows a loading state and then an error when the options fail", async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR });
    serveFormOptions();
    mswServer.use(http.get(TYPES_URL, () => delay("infinite")));
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await userEvent.click(await screen.findByRole("button", { name: "New product" }));

    expect(
      await screen.findByRole("status", { name: "Loading product options" }),
    ).toBeInTheDocument();
  });

  it("shows an error banner when the options cannot be loaded", async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR });
    serveFormOptions();
    mswServer.use(
      http.get(CATEGORIES_URL, () =>
        HttpResponse.json({ success: false, message: "Categories are down." }, { status: 500 }),
      ),
    );
    renderWithRouter(<BrandProductsPage />, { path: "/brand/products" });

    await userEvent.click(await screen.findByRole("button", { name: "New product" }));

    expect(await screen.findByText("Categories are down.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add product" })).toBeDisabled();
  });

  it("explains why the server refused the product", async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR });
    serveFormOptions();
    mswServer.use(
      http.post(CREATE_URL, () =>
        respondWithError(
          "PICKUP_ADDRESS_REQUIRED",
          "Add a pickup address inside an Outfiqe pickup area before you upload products.",
          409,
        ),
      ),
    );
    await openNewProductForm();
    await fillRequiredFields();

    await userEvent.click(screen.getByRole("button", { name: "Add product" }));

    expect(await screen.findByText(/Add a pickup address inside an Outfiqe/)).toBeInTheDocument();
  });

  it("explains a permission refusal from the server", async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR });
    serveFormOptions();
    mswServer.use(
      http.post(CREATE_URL, () => respondWithError("BRAND_PERMISSION_DENIED", "Not allowed.")),
    );
    await openNewProductForm();
    await fillRequiredFields();

    await userEvent.click(screen.getByRole("button", { name: "Add product" }));

    expect(await screen.findByText("Your role doesn't allow you to do this.")).toBeInTheDocument();
  });
});
