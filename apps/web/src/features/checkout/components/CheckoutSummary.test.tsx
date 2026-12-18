import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { Cart } from "@/features/cart";

import { PaymentMethod } from "../api/checkoutSchemas";
import { CheckoutSummary } from "./CheckoutSummary";

const aCart = (overrides: Partial<Cart> = {}): Cart =>
  ({
    subtotal: 1000,
    deliveryFee: 100,
    platformDiscountTotal: 0,
    appliedCoupon: null,
    locationId: "location-kathmandu",
    city: "Kathmandu",
    ...overrides,
  }) as Cart;

describe("CheckoutSummary", () => {
  it("shows the estimated delivery window when there is one", () => {
    render(
      <CheckoutSummary
        cart={aCart()}
        deliveryFee={100}
        paymentMethod={PaymentMethod.COD}
        codHandlingFee={50}
        isSubmitting={false}
        isOnline={true}
        deliveryWindowLabel="Fri, Oct 16 – Sun, Oct 18"
      />,
    );

    expect(screen.getByText("Estimated delivery")).toBeInTheDocument();
    expect(screen.getByText("Fri, Oct 16 – Sun, Oct 18")).toBeInTheDocument();
  });

  it("leaves the estimate out when the city has none", () => {
    render(
      <CheckoutSummary
        cart={aCart()}
        deliveryFee={100}
        paymentMethod={PaymentMethod.COD}
        codHandlingFee={50}
        isSubmitting={false}
        isOnline={true}
      />,
    );

    expect(screen.queryByText("Estimated delivery")).not.toBeInTheDocument();
  });

  it("holds the delivery fee out of the total until the address has been checked", () => {
    render(
      <CheckoutSummary
        cart={aCart()}
        deliveryFee={null}
        paymentMethod={PaymentMethod.COD}
        codHandlingFee={0}
        isSubmitting={false}
        isOnline={true}
      />,
    );

    expect(screen.getByText("Set once your address is checked")).toBeInTheDocument();
    expect(screen.getByText("Total").nextSibling).toHaveTextContent("Rs. 1,000");
  });

  it("offers to place the order when there is a connection", () => {
    render(
      <CheckoutSummary
        cart={aCart()}
        deliveryFee={100}
        paymentMethod={PaymentMethod.COD}
        codHandlingFee={50}
        isSubmitting={false}
        isOnline={true}
      />,
    );

    expect(screen.getByRole("button", { name: "Place order" })).toBeEnabled();
    expect(screen.queryByText(/checkout needs a connection/i)).not.toBeInTheDocument();
  });

  it("disables checkout and explains why once the connection drops", () => {
    render(
      <CheckoutSummary
        cart={aCart()}
        deliveryFee={100}
        paymentMethod={PaymentMethod.COD}
        codHandlingFee={50}
        isSubmitting={false}
        isOnline={false}
      />,
    );

    expect(screen.getByRole("button", { name: "You're offline" })).toBeDisabled();
    expect(screen.getByText(/checkout needs a connection/i)).toBeInTheDocument();
  });

  it("stays disabled while genuinely offline even if a submission were already in flight", () => {
    render(
      <CheckoutSummary
        cart={aCart()}
        deliveryFee={100}
        paymentMethod={PaymentMethod.ESEWA}
        codHandlingFee={50}
        isSubmitting={true}
        isOnline={false}
      />,
    );

    expect(screen.getByRole("button", { name: "Placing order…" })).toBeDisabled();
  });

  it("shows the coupon as a named discount line and subtracts it from the total", () => {
    render(
      <CheckoutSummary
        cart={aCart({
          platformDiscountTotal: 300,
          appliedCoupon: { code: "WELCOME300", discountAmount: 300, prepaidOnly: false },
        })}
        deliveryFee={100}
        paymentMethod={PaymentMethod.COD}
        codHandlingFee={50}
        isSubmitting={false}
        isOnline={true}
      />,
    );

    expect(screen.getByText("WELCOME300")).toBeInTheDocument();
    expect(screen.getByText("-Rs. 300")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Place order" })).toBeEnabled();
  });
});
