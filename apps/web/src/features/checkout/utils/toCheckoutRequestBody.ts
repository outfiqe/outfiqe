import type { CheckoutInput } from "../api/checkoutSchemas";

export const toCheckoutRequestBody = ({ location, ...shippingFields }: CheckoutInput) => ({
  ...shippingFields,
  locationId: location.locationId,
});
