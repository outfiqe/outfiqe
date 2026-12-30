import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { ProductDetail } from "../api/productDetailSchemas";
import { ProductInformation } from "./ProductInformation";

const bareProduct: ProductDetail = {
  id: "product-1",
  brand: { id: "brand-1", name: "Sample" },
  name: "Shirt",
  price: 100,
  effectivePrice: 100,
  discountPercent: null,
  type: "top",
  categorySlugs: [],
  imageUrl: null,
  lowStock: false,
  isNew: false,
  isThrift: false,
  thriftConditionRating: null,
  thriftConditionNotes: null,
  isSoldOut: false,
  sizes: [],
  isStretchable: null,
  hasSizeChart: false,
  images: [],
  wornByCount: 0,
  seenOnCreators: [],
  isSaved: false,
  avgRating: null,
  reviewCount: 0,
  rating1Count: 0,
  rating2Count: 0,
  rating3Count: 0,
  rating4Count: 0,
  rating5Count: 0,
};

describe("ProductInformation", () => {
  it("shows only the policy link for a product without details", () => {
    render(<ProductInformation product={bareProduct} />);

    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Returns and cancellation policy" })).toHaveAttribute(
      "href",
      "/legal/returns-policy",
    );
  });

  it("shows filled details and the seller", () => {
    render(
      <ProductInformation
        product={{
          ...bareProduct,
          material: "Linen",
          audience: "WOMEN",
          seller: {
            legalName: "Sample Shop",
            registeredAddress: "Somewhere",
            panNumber: "1",
            vatNumber: null,
            complaintContact: "complaints@example.com",
            returnTerms: "Ask us",
          },
        }}
      />,
    );

    expect(screen.getByText("Linen")).toBeInTheDocument();
    expect(screen.getByText("Sample Shop")).toBeInTheDocument();
    expect(screen.queryByText("VAT number")).not.toBeInTheDocument();
  });
});
