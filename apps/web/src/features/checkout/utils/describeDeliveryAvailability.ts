import type { LocationSelection } from "@/features/locations";

import type { DeliveryCoverage } from "../api/checkoutApi";

export type DeliveryAvailability = {
  canChoosePayment: boolean;
  blockedMessage: string | null;
  isCashOnDeliveryOutsideArea: boolean;
};

const NO_BRANDS = 0;

const READY: DeliveryAvailability = {
  canChoosePayment: true,
  blockedMessage: null,
  isCashOnDeliveryOutsideArea: false,
};

const blocked = (blockedMessage: string | null): DeliveryAvailability => ({
  canChoosePayment: false,
  blockedMessage,
  isCashOnDeliveryOutsideArea: false,
});

export const ADD_ADDRESS_FIRST_MESSAGE = "Add a delivery address to choose how to pay.";

const describeUnservedArea = (placeLabel: string): string =>
  `We don't deliver to ${placeLabel} yet. Choose another delivery address.`;

const describeUndeliverableBrands = (placeLabel: string, brandNames: string[]): string =>
  brandNames.length === NO_BRANDS
    ? describeUnservedArea(placeLabel)
    : `We can't deliver items from ${brandNames.join(", ")} to ${placeLabel} yet. Remove them from your bag or choose another delivery address.`;

export const describeDeliveryAvailability = ({
  location,
  coverage,
  isChecking,
  hasCheckFailed,
}: {
  location: LocationSelection | null;
  coverage: DeliveryCoverage | null;
  isChecking: boolean;
  hasCheckFailed: boolean;
}): DeliveryAvailability => {
  if (!location) return blocked(ADD_ADDRESS_FIRST_MESSAGE);
  if (hasCheckFailed) return READY;
  if (isChecking || !coverage) return blocked(null);
  const { canDeliver, canPayCashOnDelivery, isAreaServed, undeliverableBrands } = coverage;
  if (!isAreaServed) return blocked(describeUnservedArea(location.label));
  if (!canDeliver) {
    return blocked(
      describeUndeliverableBrands(
        location.label,
        undeliverableBrands.map(({ name }) => name),
      ),
    );
  }
  return { ...READY, isCashOnDeliveryOutsideArea: !canPayCashOnDelivery };
};
