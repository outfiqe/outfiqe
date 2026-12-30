import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mswServer } from "@test/integration/msw/server";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import type { ProductSummary } from "@/lib/productSearchApi";

import { ProductSelector } from "./ProductSelector";

const PRODUCTS_URL = "http://localhost:3000/api/products";
const JACKET = { id: "jacket", name: "Hooded jacket", brand: "Kastha Studio", price: 3800 };
const KNIT = { id: "knit", name: "Striped knit", brand: "Kastha Studio", price: 2100 };

const respondWithProducts = (products: ProductSummary[]) =>
  mswServer.use(
    http.get(PRODUCTS_URL, () =>
      HttpResponse.json({ success: true, message: "ok", data: { products } }),
    ),
  );

const SelectorWithState = ({ initial = [] }: { initial?: ProductSummary[] }) => {
  const [selectedProducts, setSelectedProducts] = useState(initial);
  return (
    <ProductSelector
      heading="On the banner"
      selectedProducts={selectedProducts}
      onChange={setSelectedProducts}
      maxProducts={2}
    />
  );
};

const renderSelector = (initial?: ProductSummary[]) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <SelectorWithState initial={initial} />
    </QueryClientProvider>,
  );

describe("ProductSelector", () => {
  it("adds a found product and stops at the limit", async () => {
    respondWithProducts([JACKET, KNIT]);
    const user = userEvent.setup();
    renderSelector([JACKET]);

    await user.type(screen.getByLabelText("Search products to add"), "knit");
    await user.click(await screen.findByText("Striped knit"));

    expect(screen.getByText("On the banner (2)")).toBeInTheDocument();
    expect(screen.getByText(/That is the most you can add/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Search products to add")).not.toBeInTheDocument();
  });

  it("removes a product", async () => {
    const user = userEvent.setup();
    renderSelector([JACKET]);

    await user.click(screen.getByRole("button", { name: "Remove Hooded jacket" }));

    expect(screen.getByText("No products added yet.")).toBeInTheDocument();
  });

  it("says when nothing matches", async () => {
    respondWithProducts([]);
    renderSelector();

    await userEvent.type(screen.getByLabelText("Search products to add"), "zzz");

    expect(await screen.findByText(/No products found/)).toBeInTheDocument();
  });

  it("says when the search fails", async () => {
    mswServer.use(http.get(PRODUCTS_URL, () => HttpResponse.json({}, { status: 500 })));
    renderSelector();

    await userEvent.type(screen.getByLabelText("Search products to add"), "knit");

    expect(await screen.findByRole("alert")).toHaveTextContent("Search didn't work");
  });
});
