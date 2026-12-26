import { buildBrandProductResponse, serveProductOptions } from "@test/brandProductMocks";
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
import { delay, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { BrandProductDetailPage } from "./BrandProductDetailPage";

const PRODUCT_URL = `${API_BASE}/products/mine/p-1`;
const FULL_ACCESS = ["products:view", "products:edit", "prices:manage", "stock:manage"];

const serveProduct = (overrides: Record<string, unknown> = {}) =>
  mswServer.use(http.get(PRODUCT_URL, () => respondWithData(buildBrandProductResponse(overrides))));

const renderDetail = () =>
  renderWithRouter(<BrandProductDetailPage productId="p-1" />, {
    path: "/brand/products/$productId",
    initialEntry: "/brand/products/p-1",
  });

describe("BrandProductDetailPage", () => {
  beforeEach(() => {
    serveProductOptions();
  });

  it("shows the product with its actions, sizes and public page", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    serveProduct();
    renderDetail();

    expect(await screen.findByRole("heading", { name: "Linen shirt" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /All products/ })).toHaveAttribute(
      "href",
      "/brand/products",
    );
    expect(screen.getByRole("link", { name: "See it on Outfiqe" })).toHaveAttribute(
      "href",
      expect.stringMatching(/\/product\/p-1$/),
    );
    expect(screen.getByRole("button", { name: "Manage stock" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Size chart" })).toBeInTheDocument();
  });

  it("hides the actions and the public link from a viewer of an unapproved product", async () => {
    mockBrandWorkspace({ permissionKeys: ["products:view"] });
    serveProduct({ status: "PENDING" });
    renderDetail();

    await screen.findByRole("heading", { name: "Linen shirt" });

    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "See it on Outfiqe" })).not.toBeInTheDocument();
  });

  it("shows the refreshed product after a change", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    let stock = 4;
    mswServer.use(
      http.get(PRODUCT_URL, () =>
        respondWithData(
          buildBrandProductResponse({ sizes: [{ id: "s-m", label: "M", stock, fitRange: null }] }),
        ),
      ),
      http.patch(`${API_BASE}/products/p-1/stock`, () => {
        stock = 9;
        return respondWithData([{ id: "s-m", label: "M", stock }]);
      }),
    );
    renderDetail();

    await userEvent.click(await screen.findByRole("button", { name: "Manage stock" }));
    await userEvent.clear(screen.getByLabelText("Size M"));
    await userEvent.type(screen.getByLabelText("Size M"), "9");
    await userEvent.click(screen.getByRole("button", { name: "Save stock" }));

    expect(await screen.findByRole("cell", { name: "9" })).toBeInTheDocument();
  });

  it("goes back to the list after deleting", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    let isDeleted = false;
    mswServer.use(
      http.get(PRODUCT_URL, () =>
        isDeleted
          ? respondWithError("PRODUCT_NOT_FOUND", "Product not found.", 404)
          : respondWithData(buildBrandProductResponse()),
      ),
      http.delete(`${API_BASE}/products/p-1`, () => {
        isDeleted = true;
        return respondWithData(null);
      }),
    );
    const { router } = renderDetail();

    await userEvent.click(await screen.findByRole("button", { name: "Delete" }));
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }),
    );

    await waitFor(() => expect(router.state.location.pathname).toBe("/brand/products"));
  });

  it("says the product is not found", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    mswServer.use(
      http.get(PRODUCT_URL, () => respondWithError("PRODUCT_NOT_FOUND", "Product not found.", 404)),
    );
    renderDetail();

    expect(await screen.findByRole("heading", { name: "Product not found" })).toBeInTheDocument();
  });

  it("offers another try when loading fails", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    mswServer.use(http.get(PRODUCT_URL, () => respondWithError("BOOM", "Products are down.", 500)));
    renderDetail();

    expect(await screen.findByText("Products are down.")).toBeInTheDocument();
    serveProduct();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("heading", { name: "Linen shirt" })).toBeInTheDocument();
  });

  it("shows a loading state", async () => {
    mockBrandWorkspace({ permissionKeys: FULL_ACCESS });
    mswServer.use(http.get(PRODUCT_URL, () => delay("infinite")));
    renderDetail();

    expect(await screen.findByRole("status", { name: "Loading product" })).toBeInTheDocument();
  });

  it("says so when the role cannot view products", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view"] });
    renderDetail();

    expect(
      await screen.findByRole("heading", { name: "You don't have access to this page" }),
    ).toBeInTheDocument();
  });
});
