"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Checkbox, Form, FormBanner } from "@outfiqe/design-system";
import { toast } from "@outfiqe/design-system";
import { formatRupees, generateUuid } from "@outfiqe/utils";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";

import {
  type Address,
  NEW_ADDRESS_OPTION,
  SavedAddressPicker,
  toAddressLocationSelection,
  useAddresses,
  useCreateAddress,
} from "@/features/addresses";
import { useAuth } from "@/features/auth/context/AuthContext";
import { type Cart, CART_QUERY_KEY, toCartLocationSelection } from "@/features/cart";
import { formatDeliveryWindow } from "@/features/delivery-zones";
import type { LocationSelection } from "@/features/locations";
import { redirectToPaymentGateway, useInitiatePayment } from "@/features/payments";
import { useIsOnline } from "@/features/pwa";
import { getErrorMessage } from "@/shared/lib/errorMessages";

import type { BuyNowCouponPreview } from "../api/checkoutApi";
import { type CheckoutInput, checkoutInputSchema, PaymentMethod } from "../api/checkoutSchemas";
import { COD_UNAVAILABLE_REASON } from "../constants/checkout.constants";
import { useCheckout } from "../hooks/useCheckout";
import { useCheckoutAnalytics } from "../hooks/useCheckoutAnalytics";
import { useCodEligibility } from "../hooks/useCodEligibility";
import { useDeliveryCoverage } from "../hooks/useDeliveryCoverage";
import type { BuyNowPayload } from "../utils/buyNowStorage";
import { clearBuyNowPayload } from "../utils/buyNowStorage";
import {
  ADD_ADDRESS_FIRST_MESSAGE,
  describeDeliveryAvailability,
} from "../utils/describeDeliveryAvailability";
import { BuyNowCouponForm } from "./BuyNowCouponForm";
import { CheckoutAddressFields } from "./CheckoutAddressFields";
import { CheckoutSummary } from "./CheckoutSummary";
import { PaymentMethodField } from "./PaymentMethodField";

type CheckoutFormProps = {
  cart: Cart;
  buyNow?: BuyNowPayload;
  buyNowCoupon?: BuyNowCouponPreview | null;
  onBuyNowCouponChange?: (coupon: BuyNowCouponPreview | null) => void;
};

const NO_FEE = 0;

type AddressSelection = string | typeof NEW_ADDRESS_OPTION;

const addressFieldsFrom = (address: Address) => ({
  fullName: address.fullName,
  phone: address.phone,
  address: address.address,
  location: toAddressLocationSelection(address) ?? undefined,
  landmark: address.landmark ?? "",
});

export const CheckoutForm = ({
  cart,
  buyNow,
  buyNowCoupon = null,
  onBuyNowCouponChange,
}: CheckoutFormProps) => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { state } = useAuth();
  const checkout = useCheckout();
  const { trackPaymentMethodSelect, trackOrderSubmit } = useCheckoutAnalytics({
    cart,
    isBuyNow: Boolean(buyNow),
    hasCoupon: Boolean(cart.appliedCoupon ?? buyNowCoupon),
  });
  const initiatePayment = useInitiatePayment();
  const createAddress = useCreateAddress();
  const isOnline = useIsOnline();

  const { data: savedAddresses } = useAddresses();
  const addresses = useMemo(() => savedAddresses ?? [], [savedAddresses]);
  const hasSavedAddresses = addresses.length > 0;

  const [selectedAddress, setSelectedAddress] = useState<AddressSelection>(NEW_ADDRESS_OPTION);
  const [isEditingSelectedAddress, setIsEditingSelectedAddress] = useState(false);
  const [shouldSaveNewAddress, setShouldSaveNewAddress] = useState(true);
  const hasInitializedFromSavedAddresses = useRef(false);
  const [checkoutAttemptKey] = useState(generateUuid);
  const isPlacingOrder = useRef(false);

  const emptyName = state.user?.name ?? "";
  const emptyPhone = state.user?.phone ?? "";

  const form = useForm<CheckoutInput>({
    resolver: zodResolver(checkoutInputSchema),
    defaultValues: {
      fullName: emptyName,
      phone: emptyPhone,
      address: "",
      location: toCartLocationSelection(cart) ?? undefined,
      landmark: "",
      paymentMethod: PaymentMethod.COD,
    },
    mode: "onBlur",
  });

  const paymentMethod = form.watch("paymentMethod");
  const watchedLocation: LocationSelection | undefined = form.watch("location");
  const location = watchedLocation ?? null;
  const phone = form.watch("phone");
  const codRequiresPrepaid = cart.appliedCoupon?.prepaidOnly ?? false;
  const { data: codEligibility } = useCodEligibility(phone, state.user !== null);
  const isCodBlockedByRefusals = codEligibility?.isCashOnDeliveryAllowed === false;
  const deliveryCoverage = useDeliveryCoverage(location?.locationId ?? null, buyNow);
  const { canChoosePayment, blockedMessage, isCashOnDeliveryOutsideArea } =
    describeDeliveryAvailability({ location, ...deliveryCoverage });
  const codUnavailableReason = codRequiresPrepaid
    ? COD_UNAVAILABLE_REASON.PREPAID_COUPON
    : isCodBlockedByRefusals
      ? COD_UNAVAILABLE_REASON.REFUSED_DELIVERIES
      : isCashOnDeliveryOutsideArea
        ? COD_UNAVAILABLE_REASON.OUTSIDE_CASH_AREA
        : null;

  const deliveryQuote = deliveryCoverage.coverage?.quote ?? null;
  const deliveryFee = deliveryQuote?.deliveryFee ?? null;
  const codHandlingFee = deliveryQuote?.codHandlingFee ?? NO_FEE;
  const deliveryWindowLabel = deliveryQuote?.estimatedDelivery
    ? formatDeliveryWindow(deliveryQuote.estimatedDelivery)
    : null;

  useEffect(() => {
    if (codUnavailableReason !== null && paymentMethod === PaymentMethod.COD) {
      form.setValue("paymentMethod", PaymentMethod.ESEWA);
    }
  }, [codUnavailableReason, paymentMethod, form]);

  useEffect(() => {
    if (!savedAddresses || hasInitializedFromSavedAddresses.current) return;
    hasInitializedFromSavedAddresses.current = true;

    const preferredAddress =
      savedAddresses.find((address) => address.isDefault) ?? savedAddresses[0];
    if (!preferredAddress) return;

    setSelectedAddress(preferredAddress.id);
    setIsEditingSelectedAddress(preferredAddress.locationId === null);
    form.reset({ ...form.getValues(), ...addressFieldsFrom(preferredAddress) });
  }, [savedAddresses, form]);

  const applyAddressSelection = (nextSelection: AddressSelection) => {
    setSelectedAddress(nextSelection);
    setIsEditingSelectedAddress(false);

    if (nextSelection === NEW_ADDRESS_OPTION) {
      form.reset({
        ...form.getValues(),
        fullName: emptyName,
        phone: emptyPhone,
        address: "",
        location: toCartLocationSelection(cart) ?? undefined,
        landmark: "",
      });
      return;
    }

    const picked = addresses.find((address) => address.id === nextSelection);
    if (!picked) return;
    setIsEditingSelectedAddress(picked.locationId === null);
    form.reset({ ...form.getValues(), ...addressFieldsFrom(picked) });
  };

  const isNewAddress = selectedAddress === NEW_ADDRESS_OPTION;
  const showAddressFields = isNewAddress || isEditingSelectedAddress;

  const persistNewAddressAfterCheckout = async (values: CheckoutInput) => {
    try {
      await createAddress.mutateAsync({
        label: "",
        fullName: values.fullName,
        phone: values.phone,
        address: values.address,
        location: values.location,
        landmark: values.landmark ?? "",
        isDefault: !hasSavedAddresses,
      });
    } catch {
      toast.error("Your order is placed, but we couldn't save this address for next time.");
    }
  };

  const revealAddressFieldsOnValidationError = () => {
    if (!isNewAddress) setIsEditingSelectedAddress(true);
  };

  const onSubmit = form.handleSubmit(async (values) => {
    if (isPlacingOrder.current || !canChoosePayment) return;

    if (!isOnline) {
      toast.error("Checkout needs a connection. Try again once you're back online.");
      return;
    }

    isPlacingOrder.current = true;
    trackOrderSubmit(values.paymentMethod);

    try {
      const order = await checkout.mutateAsync({
        input: values,
        idempotencyKey: checkoutAttemptKey,
        buyNow: buyNow
          ? { productId: buyNow.productId, sizeId: buyNow.sizeId, qty: buyNow.qty }
          : undefined,
        couponCode: buyNow ? (buyNowCoupon?.code ?? undefined) : undefined,
      });

      if (buyNow) clearBuyNowPayload();

      if (isNewAddress && shouldSaveNewAddress) {
        await persistNewAddressAfterCheckout(values);
      }

      if (order.paymentMethod === PaymentMethod.COD) {
        void queryClient.invalidateQueries({ queryKey: CART_QUERY_KEY });
        router.push(`/orders/${order.id}`);
        return;
      }

      const paymentInitiation = await initiatePayment.mutateAsync(order.id);
      redirectToPaymentGateway(paymentInitiation);
    } catch (error) {
      console.error("Checkout failed:", error);
      toast.error(getErrorMessage(error));
    } finally {
      isPlacingOrder.current = false;
    }
  }, revealAddressFieldsOnValidationError);

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} noValidate className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <div className="rounded-2xl border border-border p-5">
            <h2 className="font-display text-sm font-bold uppercase tracking-wide text-foreground">
              Delivery address
            </h2>

            {hasSavedAddresses && (
              <div className="mt-3">
                <SavedAddressPicker
                  addresses={addresses}
                  selectedId={selectedAddress}
                  onSelect={applyAddressSelection}
                />
              </div>
            )}

            {hasSavedAddresses && !isNewAddress && !isEditingSelectedAddress && (
              <button
                type="button"
                onClick={() => setIsEditingSelectedAddress(true)}
                className="mt-3 text-sm font-semibold text-primary-strong"
              >
                Edit these details for this order
              </button>
            )}

            {showAddressFields && <CheckoutAddressFields control={form.control} />}

            {isNewAddress && (
              <label className="mt-4 flex items-center gap-2.5 text-sm text-foreground">
                <Checkbox
                  checked={shouldSaveNewAddress}
                  onChange={(event) => setShouldSaveNewAddress(event.target.checked)}
                />
                Save this address for next time
              </label>
            )}
          </div>

          <div className="rounded-2xl border border-border p-5">
            <h2 className="mb-3 font-display text-sm font-bold uppercase tracking-wide text-foreground">
              Payment method
            </h2>
            {blockedMessage === ADD_ADDRESS_FIRST_MESSAGE && (
              <p className="mb-3 text-sm text-muted-foreground">{blockedMessage}</p>
            )}
            {blockedMessage && blockedMessage !== ADD_ADDRESS_FIRST_MESSAGE && (
              <div className="mb-3">
                <FormBanner>{blockedMessage}</FormBanner>
              </div>
            )}
            <PaymentMethodField
              isDisabled={!canChoosePayment}
              value={paymentMethod}
              onChange={(value) => {
                form.setValue("paymentMethod", value);
                trackPaymentMethodSelect(value);
              }}
              codUnavailableReason={codUnavailableReason}
            />
            {paymentMethod === PaymentMethod.COD && deliveryQuote && (
              <p className="mt-3 text-xs text-muted-foreground">
                A {formatRupees(codHandlingFee)} handling fee applies to cash on delivery.
              </p>
            )}
          </div>
        </div>

        <div className="lg:sticky lg:top-24 lg:self-start">
          <CheckoutSummary
            cart={cart}
            deliveryFee={deliveryFee}
            paymentMethod={paymentMethod}
            codHandlingFee={codHandlingFee}
            deliveryWindowLabel={deliveryWindowLabel}
            isSubmitting={checkout.isPending || initiatePayment.isPending}
            isOnline={isOnline}
            canPlaceOrder={canChoosePayment}
            couponSlot={
              buyNow && onBuyNowCouponChange ? (
                <BuyNowCouponForm
                  line={{ productId: buyNow.productId, sizeId: buyNow.sizeId, qty: buyNow.qty }}
                  appliedCoupon={buyNowCoupon}
                  onApplied={onBuyNowCouponChange}
                  onRemoved={() => onBuyNowCouponChange(null)}
                />
              ) : undefined
            }
          />
        </div>
      </form>
    </Form>
  );
};
