"use client";

import { Button } from "@outfiqe/design-system";
import type { ReactNode } from "react";

import type { Cart } from "@/features/cart";

import { PaymentMethod, type PaymentMethodValue } from "../api/checkoutSchemas";

const NO_FEE = 0;
const FREE_DELIVERY_FEE = 0;

type CheckoutSummaryProps = {
  cart: Cart;
  deliveryFee: number | null;
  paymentMethod: PaymentMethodValue;
  codHandlingFee: number;
  isSubmitting: boolean;
  isOnline: boolean;
  couponSlot?: ReactNode;
  deliveryWindowLabel?: string | null;
  canPlaceOrder?: boolean;
};

export const CheckoutSummary = ({
  cart,
  deliveryFee,
  paymentMethod,
  codHandlingFee,
  isSubmitting,
  isOnline,
  couponSlot,
  deliveryWindowLabel = null,
  canPlaceOrder = true,
}: CheckoutSummaryProps) => {
  const { subtotal, platformDiscountTotal, appliedCoupon } = cart;
  const codFee = paymentMethod === PaymentMethod.COD ? codHandlingFee : 0;
  const total = subtotal - platformDiscountTotal + (deliveryFee ?? NO_FEE) + codFee;

  return (
    <div className="rounded-2xl border border-border p-5">
      <div className="mb-3 font-display text-sm font-bold uppercase tracking-wide text-foreground">
        Order summary
      </div>

      <div className="flex justify-between py-2 text-sm text-muted-foreground">
        <span>Subtotal</span>
        <span>Rs. {subtotal.toLocaleString()}</span>
      </div>
      {couponSlot ? (
        <div className="py-2">{couponSlot}</div>
      ) : (
        appliedCoupon && (
          <div className="flex justify-between py-2 text-sm text-primary-strong">
            <span>{appliedCoupon.code}</span>
            <span>-Rs. {appliedCoupon.discountAmount.toLocaleString()}</span>
          </div>
        )
      )}
      <div className="flex justify-between py-2 text-sm text-muted-foreground">
        <span>Delivery</span>
        <span>
          {deliveryFee === null
            ? "Set once your address is checked"
            : deliveryFee === FREE_DELIVERY_FEE
              ? "Free"
              : `Rs. ${deliveryFee.toLocaleString()}`}
        </span>
      </div>
      {deliveryWindowLabel && (
        <div className="flex justify-between gap-3 py-2 text-sm text-muted-foreground">
          <span>Estimated delivery</span>
          <span className="text-right text-foreground">{deliveryWindowLabel}</span>
        </div>
      )}
      {codFee > 0 && (
        <div className="flex justify-between py-2 text-sm text-muted-foreground">
          <span>COD handling</span>
          <span>Rs. {codFee.toLocaleString()}</span>
        </div>
      )}
      <div className="mt-2 flex justify-between border-t border-border pt-3 font-display text-lg font-extrabold text-foreground">
        <span>Total</span>
        <span>Rs. {total.toLocaleString()}</span>
      </div>

      {!isOnline && (
        <p role="status" className="mt-3 text-xs text-destructive">
          Checkout needs a connection. Try again once you&apos;re back online.
        </p>
      )}

      <Button
        type="submit"
        className="mt-4 w-full"
        disabled={isSubmitting || !isOnline || !canPlaceOrder}
      >
        {isSubmitting
          ? "Placing order…"
          : !isOnline
            ? "You're offline"
            : paymentMethod === PaymentMethod.COD
              ? "Place order"
              : `Pay Rs. ${total.toLocaleString()}`}
      </Button>
    </div>
  );
};
