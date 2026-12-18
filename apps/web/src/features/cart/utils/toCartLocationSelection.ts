import type { LocationSelection } from "@/features/locations";

import type { Cart } from "../api/cartSchemas";

export const toCartLocationSelection = ({
  locationId,
  city,
}: Pick<Cart, "locationId" | "city">): LocationSelection | null =>
  locationId !== null && city !== null ? { locationId, label: city } : null;
