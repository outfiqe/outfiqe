import { Toaster } from "@outfiqe/design-system";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { ProductsPage } from "./ProductsPage";

const API_BASE = "http://localhost:3000/api";

const MEDIUM_FIT_RANGE = { minHeightCm: 160, maxHeightCm: 170, minWeightKg: 55, maxWeightKg: 65 };

type ReviewSize = {
  id: string;
  label: string;
  stock: number;
  fitRange: typeof MEDIUM_FIT_RANGE | null;
};

const product = (
  id: string,
  name: string,
  overrides: {
    isThrift?: boolean;
    thriftConditionRating?: "LIKE_NEW" | "GOOD" | "FAIR" | null;
    thriftConditionNotes?: string | null;
    productType?: { slug: string; label: string; supportsFitRanges: boolean };
    sizes?: ReviewSize[];
    isStretchable?: boolean | null;
    audience?: "WOMEN" | "MEN" | "UNISEX" | null;
  } = {},
) => ({
  id,
  name,
  price: 1_000,
  productType: { slug: "jacket", label: "Jacket", supportsFitRanges: true },
  sizes: [],
  isStretchable: null,
  categories: [],
  audience: null,
  imageUrl: null,
  lowStock: false,
  status: "PENDING" as const,
  createdAt: "2026-01-01T00:00:00.000Z",
  brand: { name: "Studio Nine" },
  isThrift: false,
  thriftConditionRating: null,
  thriftConditionNotes: null,
  ...overrides,
});

const okJson = (data: unknown) => HttpResponse.json({ success: true, message: "ok", data });

const renderPage = () =>
  renderWithRouter(
    <>
      <ProductsPage />
      <Toaster />
    </>,
    { path: "/products" },
  );

describe("ProductsPage", () => {
  it("approves a pending product", async () => {
    let approveCalled = false;
    mswServer.use(
      http.get(`${API_BASE}/products/review`, () =>
        okJson({ products: [product("product-1", "Everyday Tee")], nextCursor: null }),
      ),
      http.post(`${API_BASE}/products/product-1/approve`, () => {
        approveCalled = true;
        return okJson(null);
      }),
    );

    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Approve" }));

    expect(approveCalled).toBe(true);
    expect(await screen.findByText("Product approved.")).toBeInTheDocument();
  });

  it("shows an error toast when approving a product fails", async () => {
    mswServer.use(
      http.get(`${API_BASE}/products/review`, () =>
        okJson({ products: [product("product-1", "Everyday Tee")], nextCursor: null }),
      ),
      http.post(`${API_BASE}/products/product-1/approve`, () =>
        HttpResponse.json(
          { success: false, message: "Only platform staff can approve products." },
          { status: 403 },
        ),
      ),
    );

    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Approve" }));

    expect(
      await screen.findByText("Only platform staff can approve products."),
    ).toBeInTheDocument();
  });

  it("shows an error toast when rejecting a product fails", async () => {
    mswServer.use(
      http.get(`${API_BASE}/products/review`, () =>
        okJson({ products: [product("product-1", "Everyday Tee")], nextCursor: null }),
      ),
      http.post(`${API_BASE}/products/product-1/reject`, () =>
        HttpResponse.json(
          { success: false, message: "Only platform staff can reject products." },
          { status: 403 },
        ),
      ),
    );

    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Reject" }));

    expect(await screen.findByText("Only platform staff can reject products.")).toBeInTheDocument();
  });

  it("shows an empty state when there are no products in the tab", async () => {
    mswServer.use(
      http.get(`${API_BASE}/products/review`, () => okJson({ products: [], nextCursor: null })),
    );

    renderPage();

    expect(await screen.findByText("No products waiting for review.")).toBeInTheDocument();
  });

  it("reads the status filter from the URL on load", async () => {
    const requestedStatuses: (string | null)[] = [];
    mswServer.use(
      http.get(`${API_BASE}/products/review`, ({ request }) => {
        requestedStatuses.push(new URL(request.url).searchParams.get("status"));
        return okJson({ products: [], nextCursor: null });
      }),
    );

    renderWithRouter(
      <>
        <ProductsPage />
        <Toaster />
      </>,
      { path: "/products", initialEntry: "/products?status=APPROVED" },
    );

    await waitFor(() => expect(requestedStatuses).toContain("APPROVED"));
  });

  it("puts the chosen status in the URL and refetches", async () => {
    const requestedStatuses: (string | null)[] = [];
    mswServer.use(
      http.get(`${API_BASE}/products/review`, ({ request }) => {
        requestedStatuses.push(new URL(request.url).searchParams.get("status"));
        return okJson({ products: [], nextCursor: null });
      }),
    );

    const { router } = renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Not approved" }));

    await waitFor(() => expect(router.state.location.search).toEqual({ status: "REJECTED" }));
    await waitFor(() => expect(requestedStatuses).toContain("REJECTED"));
  });

  it("shows the declared condition rating and notes on a thrift listing", async () => {
    mswServer.use(
      http.get(`${API_BASE}/products/review`, () =>
        okJson({
          products: [
            product("product-1", "Secondhand Trench", {
              isThrift: true,
              thriftConditionRating: "GOOD",
              thriftConditionNotes: "Small mark on the left cuff.",
            }),
          ],
          nextCursor: null,
        }),
      ),
    );

    renderPage();

    expect(await screen.findByText(/thrift.*good/i)).toBeInTheDocument();
    expect(screen.getByText(/small mark on the left cuff/i)).toBeInTheDocument();
  });

  it("filters the review queue to thrift listings when the Thrift toggle is on", async () => {
    const requestedIsThrift: (string | null)[] = [];
    mswServer.use(
      http.get(`${API_BASE}/products/review`, ({ request }) => {
        requestedIsThrift.push(new URL(request.url).searchParams.get("isThrift"));
        return okJson({ products: [], nextCursor: null });
      }),
    );

    const { router } = renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Thrift" }));

    await waitFor(() => expect(router.state.location.search).toEqual({ thrift: "true" }));
    await waitFor(() => expect(requestedIsThrift).toContain("true"));
  });

  it("opens a detail modal with the full product info when a row is clicked", async () => {
    mswServer.use(
      http.get(`${API_BASE}/products/review`, () =>
        okJson({
          products: [
            product("product-1", "Everyday Tee", {
              isThrift: true,
              thriftConditionRating: "GOOD",
              thriftConditionNotes: "Small mark on the left cuff.",
            }),
          ],
          nextCursor: null,
        }),
      ),
    );

    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "View Everyday Tee" }));

    const dialog = await screen.findByRole("dialog", { name: "Everyday Tee" });
    expect(within(dialog).getByText("Studio Nine")).toBeInTheDocument();
    expect(within(dialog).getByText("Rs. 1,000")).toBeInTheDocument();
    expect(within(dialog).getByText("Small mark on the left cuff.")).toBeInTheDocument();
  });

  it("shows the brand's size chart and stretch in the detail modal", async () => {
    mswServer.use(
      http.get(`${API_BASE}/products/review`, () =>
        okJson({
          products: [
            product("product-1", "Linen Kurta", {
              isStretchable: false,
              sizes: [
                { id: "size-m", label: "M", stock: 4, fitRange: MEDIUM_FIT_RANGE },
                { id: "size-l", label: "L", stock: 2, fitRange: null },
              ],
            }),
          ],
          nextCursor: null,
        }),
      ),
    );

    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: "View Linen Kurta" }));

    const dialog = await screen.findByRole("dialog", { name: "Linen Kurta" });
    const chart = within(dialog).getByRole("table", { name: "Size chart for Linen Kurta" });
    expect(within(chart).getByText("M").closest("tr")).toHaveTextContent("160–170");
    expect(within(dialog).getByText("Non-stretch fabric")).toBeInTheDocument();
    expect(
      within(dialog).getByText("Some sizes have no height and weight range yet."),
    ).toBeInTheDocument();
  });

  it("shows no size chart for a type that doesn't take one", async () => {
    mswServer.use(
      http.get(`${API_BASE}/products/review`, () =>
        okJson({
          products: [
            product("product-1", "Canvas Tote", {
              productType: { slug: "bags", label: "Bags", supportsFitRanges: false },
              sizes: [{ id: "size-one", label: "One size", stock: 3, fitRange: null }],
            }),
          ],
          nextCursor: null,
        }),
      ),
    );

    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: "View Canvas Tote" }));

    const dialog = await screen.findByRole("dialog", { name: "Canvas Tote" });
    expect(within(dialog).queryByRole("table")).not.toBeInTheDocument();
  });

  it("closes the detail modal", async () => {
    mswServer.use(
      http.get(`${API_BASE}/products/review`, () =>
        okJson({ products: [product("product-1", "Everyday Tee")], nextCursor: null }),
      ),
    );

    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "View Everyday Tee" }));
    await screen.findByRole("dialog", { name: "Everyday Tee" });

    await user.click(screen.getByRole("button", { name: "Close" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("lists unlabelled products and labels one from its details", async () => {
    const requestedFilters: (string | null)[] = [];
    const savedLabels: unknown[] = [];
    mswServer.use(
      http.get(`${API_BASE}/products/review`, ({ request }) => {
        requestedFilters.push(new URL(request.url).searchParams.get("isUnlabelled"));
        return okJson({ products: [product("product-1", "Everyday Tee")], nextCursor: null });
      }),
      http.patch(`${API_BASE}/products/product-1/audience`, async ({ request }) => {
        savedLabels.push(await request.json());
        return okJson(product("product-1", "Everyday Tee", { audience: "UNISEX" }));
      }),
    );

    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText("Jacket · No audience label")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "No audience label" }));
    await waitFor(() => expect(requestedFilters).toEqual([null, "true"]));

    await user.click(await screen.findByRole("button", { name: "View Everyday Tee" }));
    const dialog = await screen.findByRole("dialog", { name: "Everyday Tee" });
    await user.click(within(dialog).getByRole("button", { name: "Unisex" }));

    await waitFor(() => expect(savedLabels).toEqual([{ audience: "UNISEX" }]));
  });

  it("approves a product from inside the detail modal", async () => {
    let approveCalled = false;
    mswServer.use(
      http.get(`${API_BASE}/products/review`, () =>
        okJson({ products: [product("product-1", "Everyday Tee")], nextCursor: null }),
      ),
      http.post(`${API_BASE}/products/product-1/approve`, () => {
        approveCalled = true;
        return okJson(null);
      }),
    );

    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "View Everyday Tee" }));
    const dialog = await screen.findByRole("dialog", { name: "Everyday Tee" });

    await user.click(within(dialog).getByRole("button", { name: "Approve" }));

    expect(approveCalled).toBe(true);
  });
});
