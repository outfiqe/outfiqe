import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { buildProduct, platformComponents } from "../testing/brandDashboardFixtures";
import { BrandProductCard } from "./BrandProductCard";
import { BrandProductDetail } from "./BrandProductDetail";

const { ImageComponent } = platformComponents;

describe("BrandProductCard", () => {
  it("links to the product and shows its badges and sale price", () => {
    render(
      <BrandProductCard
        {...platformComponents}
        product={buildProduct({ effectivePrice: 2000, lowStock: true })}
        href="/products/p-1"
        isMissingSizeChart
        actions={{}}
      />,
    );

    const productLink = screen.getByRole("link", { name: /Linen shirt/ });
    expect(productLink).toHaveAttribute("href", "/products/p-1");
    expect(productLink).toHaveTextContent("Rs. 2,000");
    for (const badge of ["Live", "Low stock", "Add size chart"]) {
      expect(screen.getByText(badge)).toBeInTheDocument();
    }
  });

  it("has no menu when the person may not change anything", () => {
    render(
      <BrandProductCard
        {...platformComponents}
        product={buildProduct({ imageUrl: null, isSoldOut: true, lowStock: true })}
        href="/products/p-1"
        isMissingSizeChart={false}
        actions={{}}
      />,
    );

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText("Sold out")).toBeInTheDocument();
    expect(screen.queryByText("Low stock")).not.toBeInTheDocument();
  });

  it("offers only the allowed actions and closes the menu after one is chosen", async () => {
    const manageStock = vi.fn();
    render(
      <BrandProductCard
        {...platformComponents}
        product={buildProduct()}
        href="/products/p-1"
        isMissingSizeChart={false}
        actions={{ onManageStock: manageStock, onDelete: vi.fn() }}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Product options for Linen shirt" }));
    expect(screen.getAllByRole("menuitem").map(({ textContent }) => textContent)).toEqual([
      "Manage stock",
      "Delete",
    ]);
    await userEvent.click(screen.getByRole("menuitem", { name: "Manage stock" }));

    expect(manageStock).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menuitem")).not.toBeInTheDocument();
  });
});

describe("BrandProductDetail", () => {
  it("shows photos, sale, sizes, fit and facts", async () => {
    const editProduct = vi.fn();
    render(
      <BrandProductDetail
        ImageComponent={ImageComponent}
        product={buildProduct({
          imageUrls: ["https://img.test/front.jpg", "https://img.test/back.jpg"],
          activeDiscount: {
            discountType: "FIXED",
            percentBasisPoints: null,
            fixedAmount: 500,
            endsAt: null,
          },
          sizes: [
            {
              id: "s-m",
              label: "M",
              stock: 4,
              fitRange: { minHeightCm: 160, maxHeightCm: 170, minWeightKg: 55, maxWeightKg: 65 },
            },
          ],
          description: "Soft and light.",
          material: "Linen",
          audience: "UNISEX",
        })}
        isMissingSizeChart={false}
        takesSizeChart
        actions={{ onEdit: editProduct }}
        publicPageLink={<a href="/product/p-1">See it on Outfiqe</a>}
      />,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Linen shirt" })).toBeInTheDocument();
    expect(screen.getByAltText("Linen shirt, photo 2")).toBeInTheDocument();
    expect(screen.getByText(/On sale: Rs. 500 off, until you remove it/)).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Height (cm)" })).toBeInTheDocument();
    expect(screen.getByText("Soft and light.")).toBeInTheDocument();
    expect(screen.getByText("men, summer")).toBeInTheDocument();
    expect(screen.getByText("Unisex")).toBeInTheDocument();
    expect(screen.queryByText("Warranty")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See it on Outfiqe" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(editProduct).toHaveBeenCalledOnce();
  });

  it("stays readable for a product with little information", () => {
    render(
      <BrandProductDetail
        ImageComponent={ImageComponent}
        product={buildProduct({ imageUrl: null, imageUrls: [], sizes: [], categories: [] })}
        isMissingSizeChart={false}
        takesSizeChart={false}
        actions={{}}
      />,
    );

    expect(screen.getByText("No sizes yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Details" })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Height (cm)" })).not.toBeInTheDocument();
  });

  it("shows saved height and weight ranges even to someone who can't edit the size chart", () => {
    render(
      <BrandProductDetail
        ImageComponent={ImageComponent}
        product={buildProduct({
          sizes: [
            {
              id: "s-m",
              label: "M",
              stock: 4,
              fitRange: { minHeightCm: 160, maxHeightCm: 170, minWeightKg: 55, maxWeightKg: 65 },
            },
          ],
        })}
        isMissingSizeChart={false}
        takesSizeChart={false}
        actions={{}}
      />,
    );

    expect(screen.getByRole("columnheader", { name: "Height (cm)" })).toBeInTheDocument();
  });
});
