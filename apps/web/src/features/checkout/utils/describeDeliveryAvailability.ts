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

const describeUndeliverable = (deliveryCity: string, brandNames: string[]): string =>
  brandNames.length === NO_BRANDS
    ? `We don't deliver to ${deliveryCity} yet. Choose another delivery address.`
    : `We can't deliver items from ${brandNames.join(", ")} to ${deliveryCity} yet. Remove them from your bag or choose another delivery address.`;

export const describeDeliveryAvailability = ({
  city,
  coverage,
  isChecking,
  hasCheckFailed,
}: {
  city: string;
  coverage: DeliveryCoverage | null;
  isChecking: boolean;
  hasCheckFailed: boolean;
}): DeliveryAvailability => {
  const deliveryCity = city.trim();
  if (!deliveryCity) return blocked(ADD_ADDRESS_FIRST_MESSAGE);
  if (hasCheckFailed) return READY;
  if (isChecking || !coverage) return blocked(null);
  const { canDeliver, canPayCashOnDelivery, undeliverableBrands } = coverage;
  if (!canDeliver) {
    return blocked(
      describeUndeliverable(
        deliveryCity,
        undeliverableBrands.map(({ name }) => name),
      ),
    );
  }
  return { ...READY, isCashOnDeliveryOutsideArea: !canPayCashOnDelivery };
};
