import {
  buildBrandProductResponse,
  CATEGORIES_URL,
  PRODUCT_TYPES_URL,
  serveProductOptions,
  SIZE_STANDARDS_URL,
  TOPS_STANDARD,
} from "@test/brandProductMocks";
import {
  API_BASE,
  mockBrandWorkspace,
  respondWithData,
  respondWithError,
} from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { chooseAndCropPhoto, choosePhoto, FINISH_CROP_LABEL } from "@test/productPhotoMocks";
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

vi.mock("@outfiqe/design-system", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  CropSurface: (await import("@test/CropSurfaceStub")).CropSurfaceStub,
  getCroppedImageFile: async () => new File(["cropped"], "cropped.jpg", { type: "image/jpeg" }),
}));

const PRODUCTS_URL = `${API_BASE}/products/mine`;
const CREATE_URL = `${API_BASE}/products`;
const CREATOR = ["products:view", "products:create"];

const serveFormOptions = (options: { standards?: unknown[] } = {}) => {
  serveProductOptions(options);
  mswServer.use(http.get(PRODUCTS_URL, () => respondWithData({ products: [], nextCursor: null })));
};

const createdProduct = buildBrandProductResponse({ id: "p-9", status: "PENDING", sizes: [] });

const recordCreations = () => {
  const created: unknown[] = [];
  mswServer.use(
    http.post(CREATE_URL, async ({ request }) => {
      created.push(await request.json());
      return respondWithData(createdProduct, 201);
    }),
  );
  return created;
};

const fillFitRange = async (size: string, [shortest, tallest, lightest, heaviest]: string[]) => {
  const typeInto = async (label: string, text = "") =>
    userEvent.type(screen.getByLabelText(`${label} for size ${size}`), text);
  await typeInto("Shortest height (cm)", shortest);
  await typeInto("Tallest height (cm)", tallest);
  await typeInto("Lightest weight (kg)", lightest);
  await typeInto("Heaviest weight (kg)", heaviest);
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
    await chooseAndCropPhoto("new.jpg");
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

  it("shows a loading state and then an error when the options fail", async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR });
    serveFormOptions();
    mswServer.use(http.get(PRODUCT_TYPES_URL, () => delay("infinite")));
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

  it("asks for the condition of a secondhand piece and sends it with the low stock mark", async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR });
    serveFormOptions();
    const created = recordCreations();
    await openNewProductForm();
    await fillRequiredFields();

    await userEvent.click(screen.getByRole("checkbox", { name: "Mark as low stock" }));
    await userEvent.click(
      screen.getByRole("checkbox", { name: "This is a secondhand / thrifted piece" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Add product" }));
    expect(await screen.findByText("Choose a condition", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByText("Describe the condition in at least 3 characters")).toBeInTheDocument();
    expect(created).toEqual([]);

    await userEvent.selectOptions(screen.getByLabelText("Condition"), "GOOD");
    await userEvent.type(screen.getByLabelText("Condition notes"), "Small mark on the cuff");
    await userEvent.click(screen.getByRole("button", { name: "Add product" }));

    await waitFor(() =>
      expect(created).toEqual([
        expect.objectContaining({
          lowStock: true,
          isThrift: true,
          thriftConditionRating: "GOOD",
          thriftConditionNotes: "Small mark on the cuff",
        }),
      ]),
    );
  });

  it("checks fit ranges, warns about gaps and sends the chart with the fabric stretch", async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR });
    serveFormOptions();
    const created = recordCreations();
    await openNewProductForm();
    await fillRequiredFields();

    await userEvent.type(screen.getByLabelText("Shortest height (cm) for size S"), "150");
    await userEvent.click(screen.getByRole("button", { name: "Add product" }));
    expect(
      await screen.findByText("Fill in all four numbers, or leave them all empty."),
    ).toBeInTheDocument();
    expect(created).toEqual([]);

    await userEvent.clear(screen.getByLabelText("Shortest height (cm) for size S"));
    await fillFitRange("S", ["150", "160", "45", "55"]);
    await fillFitRange("M", ["170", "180", "56", "65"]);
    expect(screen.getByText(/Nobody between 161 and 169 cm/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: /^Stretchable/ }));
    await userEvent.click(screen.getByRole("button", { name: "Add product" }));

    await waitFor(() =>
      expect(created).toEqual([
        expect.objectContaining({
          isStretchable: true,
          sizes: [
            {
              standardLabelId: "l-s",
              stock: 0,
              fitRange: { minHeightCm: 150, maxHeightCm: 160, minWeightKg: 45, maxWeightKg: 55 },
            },
            {
              standardLabelId: "l-m",
              stock: 0,
              fitRange: { minHeightCm: 170, maxHeightCm: 180, minWeightKg: 56, maxWeightKg: 65 },
            },
          ],
        }),
      ]),
    );
  });

  it("drops fit data when the type changes to one without size charts", async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR });
    serveFormOptions();
    const created = recordCreations();
    await openNewProductForm();
    await fillRequiredFields();
    await fillFitRange("S", ["150", "160", "45", "55"]);
    await userEvent.click(screen.getByRole("radio", { name: /^Stretchable/ }));

    await userEvent.selectOptions(screen.getByLabelText("Product type"), "bag");
    expect(screen.queryByRole("radio", { name: /^Stretchable/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Shortest height (cm) for size S")).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Product type"), "shirt");
    expect(screen.getByLabelText("Shortest height (cm) for size S")).toHaveValue("");
    expect(screen.getByRole("radio", { name: /^Stretchable/ })).not.toBeChecked();
    await userEvent.selectOptions(screen.getByLabelText("Product type"), "bag");
    await userEvent.click(screen.getByRole("button", { name: "Add product" }));

    await waitFor(() => expect(created).toHaveLength(1));
    expect(created[0]).not.toHaveProperty("isStretchable");
    expect(created[0]).toMatchObject({
      sizes: [
        { standardLabelId: "l-s", stock: 0 },
        { standardLabelId: "l-m", stock: 0 },
      ],
    });
  });

  it("marks the empty required details when the server asks for them", async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR });
    serveFormOptions();
    const message = "Add the material and the country of origin of this product.";
    mswServer.use(
      http.post(CREATE_URL, () => respondWithError("PRODUCT_DETAILS_REQUIRED", message, 422)),
    );
    await openNewProductForm();
    await fillRequiredFields();
    await userEvent.type(screen.getByLabelText("Material"), "Linen");

    await userEvent.click(screen.getByRole("button", { name: "Add product" }));

    await waitFor(() =>
      expect(screen.getByLabelText("Country of origin")).toHaveAttribute("aria-invalid", "true"),
    );
    expect(screen.getByLabelText("Country of origin")).toHaveFocus();
    expect(screen.getByLabelText("Material")).toHaveAttribute("aria-invalid", "false");
    expect(screen.getAllByText(message)).toHaveLength(2);
  });
});

describe("Photos on a new product", () => {
  const openFilledForm = async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR });
    serveFormOptions();
    const created = recordCreations();
    await openNewProductForm();
    await fillRequiredFields();
    return created;
  };

  const addProductButton = () => screen.getByRole("button", { name: "Add product" });

  it("waits for the crop before the product can be added", async () => {
    await openFilledForm();

    choosePhoto("new.jpg");
    expect(await screen.findByRole("button", { name: FINISH_CROP_LABEL })).toBeInTheDocument();
    expect(addProductButton()).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: FINISH_CROP_LABEL }));

    expect(addProductButton()).toBeEnabled();
  });

  it("uploads only on submit, and blocks a second submit while uploading", async () => {
    uploadWithPipelineMock.mockReset();
    uploadWithPipelineMock.mockReturnValue(new Promise(() => undefined));
    const created = await openFilledForm();
    await chooseAndCropPhoto("new.jpg");
    expect(uploadWithPipelineMock).not.toHaveBeenCalled();

    const submit = addProductButton();
    await userEvent.click(submit);

    await waitFor(() => expect(submit).toBeDisabled());
    await userEvent.type(screen.getByLabelText("Name"), "{Enter}");
    expect(uploadWithPipelineMock).toHaveBeenCalledTimes(1);
    expect(created).toEqual([]);
  });

  it("keeps the form and the photo when the upload fails", async () => {
    uploadWithPipelineMock.mockReset();
    uploadWithPipelineMock.mockRejectedValue(new Error("socket hang up"));
    const created = await openFilledForm();
    await chooseAndCropPhoto("new.jpg");

    await userEvent.click(addProductButton());

    expect(await screen.findByText("Something went wrong. Please try again.")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Linen shirt");
    expect(screen.getByText("1/6 photos")).toBeInTheDocument();
    expect(addProductButton()).toBeEnabled();
    expect(created).toEqual([]);
  });

  it("creates nothing when the form is closed while the photo uploads", async () => {
    let finishUpload: (uploaded: unknown[]) => void = () => undefined;
    uploadWithPipelineMock.mockReset();
    uploadWithPipelineMock.mockReturnValue(
      new Promise((resolve) => {
        finishUpload = resolve;
      }),
    );
    const created = await openFilledForm();
    await chooseAndCropPhoto("new.jpg");
    await userEvent.click(addProductButton());
    await waitFor(() => expect(uploadWithPipelineMock).toHaveBeenCalled());

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    finishUpload([{ url: "https://img.test/new.jpg", assetId: "asset-7" }]);
    await delay();

    expect(created).toEqual([]);
  });
});

describe("Creating a size standard from the new product form", () => {
  const CREATOR_AND_EDITOR = [...CREATOR, "products:edit"];

  const serveStandardCreation = (existing: unknown[]) => {
    const standards = [...existing];
    const added = { id: "ss-2", name: "Waists", labels: [{ id: "l-30", label: "30" }] };
    serveFormOptions({ standards: existing });
    mswServer.use(
      http.get(SIZE_STANDARDS_URL, () => respondWithData(standards)),
      http.post(SIZE_STANDARDS_URL, () => {
        standards.push(added);
        return respondWithData(added, 201);
      }),
    );
  };

  const saveNewStandard = async () => {
    await userEvent.type(await screen.findByPlaceholderText("Tops, letter sizes"), "Waists");
    await userEvent.type(screen.getByLabelText("New size"), "30{Enter}");
    await userEvent.click(screen.getByRole("button", { name: "Save size standard" }));
  };

  it("selects the first standard a brand creates and keeps what was typed", async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR_AND_EDITOR });
    serveStandardCreation([]);
    const created = recordCreations();
    await openNewProductForm();
    await userEvent.type(screen.getByLabelText("Name"), "Linen shirt");
    expect(screen.getByRole("button", { name: "Add product" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Create size standard" }));
    await saveNewStandard();

    expect(await screen.findByLabelText("Size standard")).toHaveValue("ss-2");
    expect(screen.getByLabelText("Stock for size 30")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Linen shirt");
    expect(screen.queryByPlaceholderText("Tops, letter sizes")).not.toBeInTheDocument();
    expect(created).toEqual([]);
  });

  it("adds another standard beside the picker and switches to it", async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR_AND_EDITOR });
    serveStandardCreation([TOPS_STANDARD]);
    await openNewProductForm();
    await userEvent.selectOptions(screen.getByLabelText("Size standard"), "ss-1");

    await userEvent.click(screen.getByRole("button", { name: "New size standard" }));
    await saveNewStandard();

    await waitFor(() => expect(screen.getByLabelText("Size standard")).toHaveValue("ss-2"));
    expect(screen.queryByLabelText("Stock for size S")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Stock for size 30")).toBeInTheDocument();
  });

  it("closes only the size standard form on Escape", async () => {
    mockBrandWorkspace({ permissionKeys: CREATOR_AND_EDITOR });
    serveStandardCreation([TOPS_STANDARD]);
    await openNewProductForm();
    await userEvent.type(screen.getByLabelText("Name"), "Linen shirt");
    const opener = screen.getByRole("button", { name: "New size standard" });
    await userEvent.click(opener);
    expect(screen.getByPlaceholderText("Tops, letter sizes")).toHaveFocus();

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByPlaceholderText("Tops, letter sizes")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Linen shirt");
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it.each([
    ["has none", [], "Ask someone who can edit products to create one."],
    ["has one", [TOPS_STANDARD], "Need another size standard? Ask someone who can edit products."],
  ])(
    "tells someone who cannot edit products whom to ask when the brand %s",
    async (_situation, standards, message) => {
      mockBrandWorkspace({ permissionKeys: CREATOR });
      serveFormOptions({ standards });
      await openNewProductForm();

      expect(screen.getByText(new RegExp(message.replace("?", "\\?")))).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /size standard$/i })).not.toBeInTheDocument();
    },
  );
});
