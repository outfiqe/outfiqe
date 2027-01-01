import { createApiClient, createBrandProductsApi } from "@outfiqe/client";
import type { FitRangeDraft } from "@outfiqe/utils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";

import { platformComponents } from "../testing/brandDashboardFixtures";
import { BrandProductAudienceReminder } from "./BrandProductAudienceReminder";
import { FabricStretchField } from "./FabricStretchField";
import { FitRangeInputs } from "./FitRangeInputs";

const EMPTY_FIT_RANGE: FitRangeDraft = {
  minHeightCm: "",
  maxHeightCm: "",
  minWeightKg: "",
  maxWeightKg: "",
};

const UNLABELLED_PRODUCT = {
  id: "product-1",
  name: "Linen shirt",
  price: 2500,
  effectivePrice: 2500,
  activeDiscount: null,
  imageUrl: null,
  imageUrls: [],
  lowStock: false,
  isSoldOut: false,
  status: "APPROVED",
  sizes: [],
  type: "shirts",
  categories: [],
  categorySlugs: [],
  audience: null,
  isStretchable: null,
  isThrift: false,
  thriftConditionRating: null,
  thriftConditionNotes: null,
} as const;

const buildProductsApi = (unlabelledCount: number) => ({
  ...createBrandProductsApi(createApiClient({ baseURL: "/api" })),
  getAudienceSummary: vi.fn().mockResolvedValue({ unlabelledCount }),
  listUnlabelled: vi.fn().mockResolvedValue({ products: [UNLABELLED_PRODUCT], nextCursor: null }),
  labelAudience: vi.fn().mockResolvedValue({ updatedCount: 1 }),
});

const renderReminder = (
  brandProductsApi: ReturnType<typeof buildProductsApi>,
  reminderProps: { isEnabled?: boolean; labellingBlockedReason?: string } = {},
) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <BrandProductAudienceReminder
        ImageComponent={platformComponents.ImageComponent}
        brandProductsApi={brandProductsApi}
        describeLoadError={() => "Couldn't load your products"}
        describeSaveError={() => "Couldn't save the labels"}
        {...reminderProps}
      />
    </QueryClientProvider>,
  );

describe("FabricStretchField", () => {
  it("starts with nothing chosen and reports whether the fabric stretches", async () => {
    const chooseStretch = vi.fn();
    render(<FabricStretchField value={null} onChange={chooseStretch} />);
    for (const option of screen.getAllByRole("radio")) expect(option).not.toBeChecked();

    await userEvent.click(screen.getByRole("radio", { name: /^Stretchable/ }));
    await userEvent.click(screen.getByRole("radio", { name: /^Non-stretch/ }));

    expect(chooseStretch.mock.calls).toEqual([[true], [false]]);
  });

  it("shows the saved answer", () => {
    render(<FabricStretchField value={false} onChange={vi.fn()} />);

    expect(screen.getByRole("radio", { name: /^Non-stretch/ })).toBeChecked();
  });
});

describe("FitRangeInputs", () => {
  it("changes only the measurement that was typed", async () => {
    const changeFitRange = vi.fn();
    const firstInputRef = createRef<HTMLInputElement>();
    render(
      <FitRangeInputs
        sizeLabel="M"
        value={{ ...EMPTY_FIT_RANGE, minHeightCm: "160" }}
        problem={null}
        onChange={changeFitRange}
        firstInputRef={firstInputRef}
      />,
    );

    await userEvent.type(screen.getByLabelText("Tallest height (cm) for size M"), "7");

    expect(changeFitRange).toHaveBeenCalledWith({
      ...EMPTY_FIT_RANGE,
      minHeightCm: "160",
      maxHeightCm: "7",
    });
    expect(firstInputRef.current).toBe(screen.getByLabelText("Shortest height (cm) for size M"));
  });

  it("ties the problem to every input", () => {
    render(
      <FitRangeInputs
        sizeLabel="M"
        value={EMPTY_FIT_RANGE}
        problem="Fill in all four numbers"
        onChange={vi.fn()}
      />,
    );

    for (const input of screen.getAllByRole("textbox")) {
      expect(input).toBeInvalid();
      expect(input).toHaveAccessibleDescription("Fill in all four numbers");
    }
  });
});

describe("BrandProductAudienceReminder", () => {
  it("labels the products that don't say who they're for", async () => {
    const brandProductsApi = buildProductsApi(1);
    renderReminder(brandProductsApi);

    await userEvent.click(await screen.findByRole("button", { name: /label products/i }));
    await userEvent.click(await screen.findByRole("checkbox", { name: /Linen shirt/ }));
    await userEvent.click(screen.getByRole("button", { name: "Unisex" }));

    await waitFor(() =>
      expect(brandProductsApi.labelAudience).toHaveBeenCalledWith({
        productIds: ["product-1"],
        audience: "UNISEX",
      }),
    );
  });

  it("shows the wording the app passed in when saving fails", async () => {
    const brandProductsApi = buildProductsApi(1);
    brandProductsApi.labelAudience.mockRejectedValue(new Error("offline"));
    renderReminder(brandProductsApi);

    await userEvent.click(await screen.findByRole("button", { name: /label products/i }));
    await userEvent.click(await screen.findByRole("checkbox", { name: /Linen shirt/ }));
    await userEvent.click(screen.getByRole("button", { name: "Men" }));

    expect(await screen.findByText("Couldn't save the labels")).toBeInTheDocument();
  });

  it("asks for nothing while it is turned off", () => {
    const brandProductsApi = buildProductsApi(1);
    renderReminder(brandProductsApi, { isEnabled: false });

    expect(brandProductsApi.getAudienceSummary).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
