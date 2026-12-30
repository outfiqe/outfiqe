import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";

import { platformComponents } from "../testing/brandDashboardFixtures";
import { LabelProductsModal, MAX_PRODUCTS_LABELLED_AT_ONCE } from "./LabelProductsModal";
import { ProductAudienceField } from "./ProductAudienceField";
import { UnlabelledProductsNotice } from "./UnlabelledProductsNotice";

const SHIRT = { id: "p-1", name: "Linen shirt", imageUrl: null };
const JACKET = { id: "p-2", name: "Wool jacket", imageUrl: null };

const buildModalProps = (
  overrides: Partial<ComponentProps<typeof LabelProductsModal>> = {},
): ComponentProps<typeof LabelProductsModal> => ({
  ImageComponent: platformComponents.ImageComponent,
  products: [SHIRT, JACKET],
  isLoading: false,
  loadErrorMessage: null,
  onRetry: vi.fn(),
  hasMore: false,
  isLoadingMore: false,
  onLoadMore: vi.fn(),
  savingAudience: null,
  saveErrorMessage: null,
  onLabel: vi.fn(),
  onClose: vi.fn(),
  ...overrides,
});

describe("ProductAudienceField", () => {
  it("starts with nothing chosen and reports the choice", async () => {
    const chooseAudience = vi.fn();
    render(
      <ProductAudienceField value={null} onChange={chooseAudience} errorMessage="Choose one" />,
    );

    expect(screen.getByRole("group", { name: "Who is it for?" })).toBeInTheDocument();
    for (const option of screen.getAllByRole("radio")) expect(option).not.toBeChecked();
    expect(screen.getByRole("alert")).toHaveTextContent("Choose one");

    await userEvent.click(screen.getByRole("radio", { name: /^Unisex/ }));

    expect(chooseAudience).toHaveBeenCalledWith("UNISEX");
  });
});

describe("UnlabelledProductsNotice", () => {
  it("counts one product in the singular", () => {
    render(<UnlabelledProductsNotice unlabelledCount={1} onLabelProducts={vi.fn()} />);

    expect(screen.getByRole("status")).toHaveTextContent("1 product doesn't say who it's for.");
  });

  it("opens labelling for several products", async () => {
    const openLabelling = vi.fn();
    render(<UnlabelledProductsNotice unlabelledCount={12} onLabelProducts={openLabelling} />);

    expect(screen.getByRole("status")).toHaveTextContent("12 products don't say who they're for.");
    await userEvent.click(screen.getByRole("button", { name: "Label products" }));

    expect(openLabelling).toHaveBeenCalledOnce();
  });
});

describe("LabelProductsModal", () => {
  it("labels only the ticked products", async () => {
    const labelProducts = vi.fn();
    render(<LabelProductsModal {...buildModalProps({ onLabel: labelProducts })} />);

    expect(screen.getByRole("button", { name: "Men" })).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox", { name: "Wool jacket" }));
    await userEvent.click(screen.getByRole("button", { name: "Men" }));

    expect(labelProducts).toHaveBeenCalledWith(["p-2"], "MEN");
  });

  it("selects and clears everything shown", async () => {
    render(<LabelProductsModal {...buildModalProps()} />);

    await userEvent.click(screen.getByRole("checkbox", { name: "Select all shown" }));
    expect(screen.getByText("Mark 2 selected as")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("checkbox", { name: "Select all shown" }));
    expect(screen.getByText("Tick a product first")).toBeInTheDocument();
  });

  it("forgets a ticked product once it has been labelled and left the list", async () => {
    const { rerender } = render(<LabelProductsModal {...buildModalProps()} />);
    await userEvent.click(screen.getByRole("checkbox", { name: "Linen shirt" }));

    rerender(<LabelProductsModal {...buildModalProps({ products: [JACKET] })} />);

    expect(screen.getByText("Tick a product first")).toBeInTheDocument();
  });

  it("stops at the most products that can be labelled together", async () => {
    const products = Array.from(
      { length: MAX_PRODUCTS_LABELLED_AT_ONCE + 1 },
      (_unused, index) => ({
        id: `p-${index}`,
        name: `Product number ${index}`,
        imageUrl: null,
      }),
    );
    render(<LabelProductsModal {...buildModalProps({ products })} />);

    await userEvent.click(screen.getByRole("checkbox", { name: "Select all shown" }));

    expect(screen.getByText("Mark 50 selected as")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Product number 50" })).toBeDisabled();
  });

  it("offers a retry when products fail to load", async () => {
    const retry = vi.fn();
    render(
      <LabelProductsModal
        {...buildModalProps({ products: [], loadErrorMessage: "Couldn't load.", onRetry: retry })}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(retry).toHaveBeenCalledOnce();
  });

  it("says so when every product has a label", () => {
    render(<LabelProductsModal {...buildModalProps({ products: [] })} />);

    expect(screen.getByText("All done. Every product says who it's for.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Women" })).not.toBeInTheDocument();
  });
});
