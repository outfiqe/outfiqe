"use client";

import { formatRupees } from "@outfiqe/utils";
import { useEffect, useRef } from "react";

import { useAddresses } from "@/features/addresses";
import { useDeliveryQuote } from "@/features/delivery-zones";
import { LocationPicker, type LocationSelection } from "@/features/locations";

import type { Cart } from "../api/cartSchemas";
import { useUpdateCartLocation } from "../hooks/useUpdateCartLocation";
import { toCartLocationSelection } from "../utils/toCartLocationSelection";

const FREE_DELIVERY_FEE = 0;
const NO_FREE_DELIVERY_THRESHOLD = 0;

type CartLocationFieldProps = {
  cart: Pick<Cart, "locationId" | "city" | "subtotal">;
};

export const CartLocationField = ({ cart }: CartLocationFieldProps) => {
  const { locationId, subtotal } = cart;
  const selectedLocation = toCartLocationSelection(cart);
  const updateLocation = useUpdateCartLocation();
  const { data: savedAddresses } = useAddresses();
  const { data: deliveryQuote } = useDeliveryQuote(locationId, subtotal);
  const hasTriedAddressLocation = useRef(false);

  const defaultAddressLocationId = savedAddresses?.find(
    (savedAddress) => savedAddress.isDefault,
  )?.locationId;

  const { mutate: saveCartLocation } = updateLocation;
  useEffect(() => {
    if (locationId !== null || !defaultAddressLocationId) return;
    if (hasTriedAddressLocation.current) return;
    hasTriedAddressLocation.current = true;
    saveCartLocation(defaultAddressLocationId);
  }, [locationId, defaultAddressLocationId, saveCartLocation]);

  const changeLocation = (chosenLocation: LocationSelection | null) => {
    if (chosenLocation === null || chosenLocation.locationId === locationId) return;
    updateLocation.mutate(chosenLocation.locationId);
  };

  return (
    <div className="mb-5 space-y-1.5 rounded-2xl border border-border p-5">
      <label htmlFor="cart-location" className="block text-xs font-medium text-muted-foreground">
        Delivering to
      </label>
      <LocationPicker
        id="cart-location"
        value={selectedLocation}
        onChange={changeLocation}
        disabled={updateLocation.isPending}
      />
      {deliveryQuote && selectedLocation && (
        <p className="text-xs text-muted-foreground">
          {deliveryQuote.deliveryFee === FREE_DELIVERY_FEE
            ? "Free delivery"
            : `${formatRupees(deliveryQuote.deliveryFee)} delivery`}
          {deliveryQuote.freeDeliveryThreshold > NO_FREE_DELIVERY_THRESHOLD &&
            ` · free over ${formatRupees(deliveryQuote.freeDeliveryThreshold)}`}
        </p>
      )}
    </div>
  );
};
