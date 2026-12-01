import type { AddressFormInput } from "../api/addressSchemas";

export const toAddressRequestBody = ({ location, ...addressFields }: AddressFormInput) => ({
  ...addressFields,
  locationId: location.locationId,
});
