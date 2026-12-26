import { buildBrandProductResponse } from "@test/brandProductMocks";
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
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { BrandDiscountsPage } from "./BrandDiscountsPage";

const PRODUCTS_URL = `${API_BASE}/products/mine`;
const DISCOUNT_URL = `${API_BASE}/products/p-1/discount`;
const PRICE_MANAGER = ["products:view", "prices:manage"];

const buildDiscount = (overrides: Record<string, unknown> = {}) => ({
  id: "d-1",
  discountType: "PERCENT",
  percentBasisPoints: 2000,
  fixedAmount: null,
  startsAt: "2026-12-01T00:00:00.000Z",
  endsAt: null,
  ...overrides,
});

const buildProduct = (overrides: Record<string, unknown> = {}) =>
  buildBrandProductResponse({ imageUrl: null, imageUrls: [], sizes: [], ...overrides });

const serveProducts = (products: unknown[], nextCursor: string | null = null) =>
  mswServer.use(http.get(PRODUCTS_URL, () => respondWithData({ products, nextCursor })));

const renderPage = () => renderWithRouter(<BrandDiscountsPage />, { path: "/brand/discounts" });

describe("BrandDiscountsPage", () => {
  it("shows each product's sale next to its list price", async () => {
    mockBrandWorkspace({ permissionKeys: PRICE_MANAGER });
    serveProducts([
      buildProduct({ effectivePrice: 2000, activeDiscount: buildDiscount() }),
      buildProduct({ id: "p-2", name: "Wool scarf" }),
    ]);
    renderPage();

    const saleRow = within((await screen.findByText("Linen shirt")).closest("li") ?? document.body);
    expect(saleRow.getByText("Rs. 2,000")).toBeInTheDocument();
    expect(saleRow.getByText("20% off")).toBeInTheDocument();
    expect(saleRow.getByText("Until you remove it")).toBeInTheDocument();
    expect(screen.getByText("No sale")).toBeInTheDocument();
    expect(saleRow.getByRole("link", { name: /Linen shirt/ })).toHaveAttribute(
      "href",
      "/brand/products/p-1",
    );
  });

  it("shows a loading state while products load", async () => {
    mockBrandWorkspace({ permissionKeys: PRICE_MANAGER });
    mswServer.use(http.get(PRODUCTS_URL, () => delay("infinite")));
    renderPage();

    expect(await screen.findByRole("heading", { name: "Discounts" })).toBeInTheDocument();
    expect(screen.queryByText("No products to put on sale yet.")).not.toBeInTheDocument();
  });

  it("names the search when nothing matches and says so when there are no products", async () => {
    mockBrandWorkspace({ permissionKeys: PRICE_MANAGER });
    serveProducts([]);
    renderPage();

    expect(await screen.findByText("No products to put on sale yet.")).toBeInTheDocument();

    await userEvent.type(screen.getByRole("textbox", { name: "Search products" }), "silk");

    expect(await screen.findByText('No products match "silk".')).toBeInTheDocument();
  });

  it("shows an error banner when the list fails", async () => {
    mockBrandWorkspace({ permissionKeys: PRICE_MANAGER });
    mswServer.use(
      http.get(PRODUCTS_URL, () =>
        HttpResponse.json({ success: false, message: "Products are down." }, { status: 500 }),
      ),
    );
    renderPage();

    expect(await screen.findByText("Products are down.")).toBeInTheDocument();
  });

  it("loads more products", async () => {
    mockBrandWorkspace({ permissionKeys: PRICE_MANAGER });
    mswServer.use(
      http.get(PRODUCTS_URL, ({ request }) =>
        new URL(request.url).searchParams.get("cursor")
          ? respondWithData({
              products: [buildProduct({ id: "p-2", name: "Wool scarf" })],
              nextCursor: null,
            })
          : respondWithData({ products: [buildProduct()], nextCursor: "cursor-1" }),
      ),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Load more" }));

    expect(await screen.findByText("Wool scarf")).toBeInTheDocument();
  });

  it("starts a percent sale", async () => {
    mockBrandWorkspace({ permissionKeys: PRICE_MANAGER });
    serveProducts([buildProduct()]);
    const created: Record<string, unknown>[] = [];
    mswServer.use(
      http.post(DISCOUNT_URL, async ({ request }) => {
        const body = await request.json();
        if (typeof body === "object" && body !== null) created.push({ ...body });
        return respondWithData(buildDiscount({ percentBasisPoints: 3000 }), 201);
      }),
    );
    renderPage();

    await userEvent.click(
      await screen.findByRole("button", { name: "Start sale for Linen shirt" }),
    );
    const percentInput = await screen.findByLabelText("Percent off");
    await userEvent.clear(percentInput);
    await userEvent.type(percentInput, "30");
    expect(screen.getByText("Shoppers pay Rs. 1,750.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Start sale" }));

    await waitFor(() => expect(created).toHaveLength(1));
    expect(created[0]).toMatchObject({
      discountType: "PERCENT",
      percentBasisPoints: 3000,
      endsAt: null,
    });
  });

  it("starts a fixed-amount sale", async () => {
    mockBrandWorkspace({ permissionKeys: PRICE_MANAGER });
    serveProducts([buildProduct()]);
    const created: Record<string, unknown>[] = [];
    mswServer.use(
      http.post(DISCOUNT_URL, async ({ request }) => {
        const body = await request.json();
        if (typeof body === "object" && body !== null) created.push({ ...body });
        return respondWithData(buildDiscount({ discountType: "FIXED", fixedAmount: 400 }), 201);
      }),
    );
    renderPage();

    await userEvent.click(
      await screen.findByRole("button", { name: "Start sale for Linen shirt" }),
    );
    await userEvent.selectOptions(await screen.findByLabelText("Discount type"), "FIXED");
    await userEvent.type(screen.getByLabelText("Amount off (Rs.)"), "400");
    await userEvent.click(screen.getByRole("button", { name: "Start sale" }));

    await waitFor(() => expect(created).toHaveLength(1));
    expect(created[0]).toMatchObject({ discountType: "FIXED", fixedAmount: 400 });
  });

  it("refuses a discount above the ceiling before calling the server", async () => {
    mockBrandWorkspace({ permissionKeys: PRICE_MANAGER });
    serveProducts([buildProduct()]);
    renderPage();

    await userEvent.click(
      await screen.findByRole("button", { name: "Start sale for Linen shirt" }),
    );
    const percentInput = await screen.findByLabelText("Percent off");
    await userEvent.clear(percentInput);
    await userEvent.type(percentInput, "90");
    await userEvent.click(screen.getByRole("button", { name: "Start sale" }));

    expect(await screen.findByText("Use a number up to 70.")).toBeInTheDocument();
  });

  it("edits the running sale and clears its end date", async () => {
    mockBrandWorkspace({ permissionKeys: PRICE_MANAGER });
    serveProducts([buildProduct({ effectivePrice: 2000, activeDiscount: buildDiscount() })]);
    const updates: Record<string, unknown>[] = [];
    mswServer.use(
      http.patch(DISCOUNT_URL, async ({ request }) => {
        const body = await request.json();
        if (typeof body === "object" && body !== null) updates.push({ ...body });
        return respondWithData(buildDiscount({ percentBasisPoints: 1500 }));
      }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Edit sale for Linen shirt" }));
    const percentInput = await screen.findByLabelText("Percent off");
    await userEvent.clear(percentInput);
    await userEvent.type(percentInput, "15");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(updates).toEqual([
        { discountType: "PERCENT", percentBasisPoints: 1500, endsAt: null },
      ]),
    );
  });

  it("starts a fresh sale when the one being edited has already ended", async () => {
    mockBrandWorkspace({ permissionKeys: PRICE_MANAGER });
    serveProducts([buildProduct({ activeDiscount: buildDiscount() })]);
    const created: unknown[] = [];
    mswServer.use(
      http.patch(DISCOUNT_URL, () =>
        respondWithError("DISCOUNT_NOT_FOUND", "No active discount.", 404),
      ),
      http.post(DISCOUNT_URL, async ({ request }) => {
        created.push(await request.json());
        return respondWithData(buildDiscount(), 201);
      }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Edit sale for Linen shirt" }));
    await userEvent.click(await screen.findByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(created).toHaveLength(1));
  });

  it("removes a sale after confirming", async () => {
    mockBrandWorkspace({ permissionKeys: PRICE_MANAGER });
    serveProducts([buildProduct({ effectivePrice: 2000, activeDiscount: buildDiscount() })]);
    const removed: string[] = [];
    mswServer.use(
      http.delete(DISCOUNT_URL, () => {
        removed.push("p-1");
        return respondWithData(null);
      }),
    );
    renderPage();

    await userEvent.click(
      await screen.findByRole("button", { name: "Remove sale for Linen shirt" }),
    );
    const confirmDialog = await screen.findByRole("dialog");
    await userEvent.click(within(confirmDialog).getByRole("button", { name: "Remove sale" }));

    await waitFor(() => expect(removed).toEqual(["p-1"]));
  });

  it("explains a permission refusal from the server", async () => {
    mockBrandWorkspace({ permissionKeys: PRICE_MANAGER });
    serveProducts([buildProduct()]);
    mswServer.use(
      http.post(DISCOUNT_URL, () => respondWithError("BRAND_PERMISSION_DENIED", "Not allowed.")),
    );
    renderPage();

    await userEvent.click(
      await screen.findByRole("button", { name: "Start sale for Linen shirt" }),
    );
    await userEvent.click(await screen.findByRole("button", { name: "Start sale" }));

    expect(await screen.findByText("Your role doesn't allow you to do this.")).toBeInTheDocument();
  });

  it("explains that the list needs product viewing when the role only manages prices", async () => {
    mockBrandWorkspace({ permissionKeys: ["prices:manage"] });
    renderPage();

    expect(await screen.findByText(/can't see the product list/)).toBeInTheDocument();
  });

  it("says so when the role cannot manage prices", async () => {
    mockBrandWorkspace({ permissionKeys: ["products:view"] });
    renderPage();

    expect(
      await screen.findByRole("heading", { name: "You don't have access to this page" }),
    ).toBeInTheDocument();
  });
});
