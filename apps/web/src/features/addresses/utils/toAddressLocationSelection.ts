import type { LocationSelection } from "@/features/locations";

import type { Address } from "../api/addressSchemas";

export const toAddressLocationSelection = ({
  locationId,
  city,
}: Pick<Address, "locationId" | "city">): LocationSelection | null =>
  locationId === null ? null : { locationId, label: city };
