import { describe, expect, it } from "vitest";

import { recordRequests } from "../testing/recordRequests";
import {
  type BrandProduct,
  createBrandProductsApi,
  type ProductCreateInput,
  type ProductDiscount,
} from "./index";

const SAVED_DISCOUNT: ProductDiscount = {
  id: "discount-1",
  discountType: "PERCENT",
  percentBasisPoints: 2000,
  fixedAmount: null,
  startsAt: "2026-10-01T00:00:00.000Z",
  endsAt: null,
};

const SAVED_PRODUCT: BrandProduct = {
  id: "product-1",
  name: "Linen shirt",
  price: 2500,
  effectivePrice: 2000,
  activeDiscount: SAVED_DISCOUNT,
  imageUrl: null,
  imageUrls: [],
  lowStock: false,
  isSoldOut: false,
  status: "APPROVED",
  sizes: [{ id: "size-1", label: "M", stock: 4, fitRange: null }],
  type: "shirts",
  categories: ["Casual"],
  categorySlugs: ["casual"],
  audience: "UNISEX",
  isStretchable: null,
  isThrift: false,
  thriftConditionRating: null,
  thriftConditionNotes: null,
};

const NEW_PRODUCT: ProductCreateInput = {
  name: "Linen shirt",
  price: 2500,
  type: "shirts",
  audience: "UNISEX",
  categories: ["casual"],
  sizeStandardId: "standard-1",
  sizes: [{ standardLabelId: "label-1", stock: 4, fitRange: null }],
  isStretchable: null,
};

const SIZE_CHART = { isStretchable: true, sizes: [{ sizeId: "size-1", fitRange: null }] };
const STOCK_ADJUSTMENTS = [{ sizeId: "size-1", delta: -1 }];

describe("createBrandProductsApi", () => {
  it("lists the brand's own products by search and cursor", async () => {
    const productPage = { products: [SAVED_PRODUCT], nextCursor: "product-1" };
    const { client, requests } = recordRequests(productPage);

    await expect(
      createBrandProductsApi(client).list({ search: "linen", cursor: "product-0" }),
    ).resolves.toEqual(productPage);

    expect(requests[0]).toMatchObject({
      method: "get",
      url: "/products/mine",
      params: { search: "linen", cursor: "product-0" },
    });
  });

  it("lists only the products without an audience", async () => {
    const { client, requests } = recordRequests({ products: [], nextCursor: null });

    await createBrandProductsApi(client).listUnlabelled("product-0");

    expect(requests[0]).toMatchObject({
      url: "/products/mine",
      params: { cursor: "product-0", isUnlabelled: true },
    });
  });

  it("reads how many products need an audience", async () => {
    const { client, requests } = recordRequests({ unlabelledCount: 3 });

    await expect(createBrandProductsApi(client).getAudienceSummary()).resolves.toEqual({
      unlabelledCount: 3,
    });

    expect(requests[0]).toMatchObject({ method: "get", url: "/products/mine/audience-summary" });
  });

  it("labels several products at once", async () => {
    const { client, requests } = recordRequests({ updatedCount: 2 });
    const labels = { productIds: ["product-1", "product-2"], audience: "WOMEN" } as const;

    await expect(
      createBrandProductsApi(client).labelAudience({
        ...labels,
        productIds: [...labels.productIds],
      }),
    ).resolves.toEqual({ updatedCount: 2 });

    expect(requests[0]).toMatchObject({
      method: "patch",
      url: "/products/mine/audience",
      body: labels,
    });
  });

  it("reads, adds and edits a product", async () => {
    const { client, requests } = recordRequests(SAVED_PRODUCT);
    const brandProductsApi = createBrandProductsApi(client);

    await expect(brandProductsApi.get("product-1")).resolves.toEqual(SAVED_PRODUCT);
    await expect(brandProductsApi.create(NEW_PRODUCT)).resolves.toEqual(SAVED_PRODUCT);
    await expect(brandProductsApi.update("product-1", { price: 2600 })).resolves.toEqual(
      SAVED_PRODUCT,
    );

    expect(requests).toEqual([
      expect.objectContaining({ method: "get", url: "/products/mine/product-1" }),
      expect.objectContaining({ method: "post", url: "/products", body: NEW_PRODUCT }),
      expect.objectContaining({
        method: "patch",
        url: "/products/product-1",
        body: { price: 2600 },
      }),
    ]);
  });

  it("saves the size chart, stock changes and removal", async () => {
    const sizeChartRequest = recordRequests(SAVED_PRODUCT);
    const stockRequest = recordRequests(SAVED_PRODUCT.sizes);
    const removeRequest = recordRequests(null);

    await createBrandProductsApi(sizeChartRequest.client).updateSizeChart("product-1", SIZE_CHART);
    await expect(
      createBrandProductsApi(stockRequest.client).adjustStock("product-1", STOCK_ADJUSTMENTS),
    ).resolves.toEqual(SAVED_PRODUCT.sizes);
    await createBrandProductsApi(removeRequest.client).remove("product-1");

    expect(sizeChartRequest.requests[0]).toMatchObject({
      method: "put",
      url: "/products/product-1/size-chart",
      body: SIZE_CHART,
    });
    expect(stockRequest.requests[0]).toMatchObject({
      method: "patch",
      url: "/products/product-1/stock",
      body: { adjustments: STOCK_ADJUSTMENTS },
    });
    expect(removeRequest.requests[0]).toMatchObject({
      method: "delete",
      url: "/products/product-1",
    });
  });

  it("starts, changes and ends a sale", async () => {
    const { client, requests } = recordRequests(SAVED_DISCOUNT);
    const brandProductsApi = createBrandProductsApi(client);
    const newSale = {
      discountType: "PERCENT",
      percentBasisPoints: 2000,
      startsAt: SAVED_DISCOUNT.startsAt,
    } as const;

    await expect(brandProductsApi.setDiscount("product-1", newSale)).resolves.toEqual(
      SAVED_DISCOUNT,
    );
    await expect(brandProductsApi.updateDiscount("product-1", { endsAt: null })).resolves.toEqual(
      SAVED_DISCOUNT,
    );
    await brandProductsApi.removeDiscount("product-1");

    const url = "/products/product-1/discount";
    expect(requests).toEqual([
      expect.objectContaining({ method: "post", url, body: newSale }),
      expect.objectContaining({ method: "patch", url, body: { endsAt: null } }),
      expect.objectContaining({ method: "delete", url }),
    ]);
  });

  it("refuses a product the server sent in an unknown shape", async () => {
    const { client } = recordRequests({ id: "product-1" });

    await expect(createBrandProductsApi(client).get("product-1")).rejects.toThrow();
  });
});
