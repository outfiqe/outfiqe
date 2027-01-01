import { createPickupLocationsApi } from "@outfiqe/client";

import { apiClient } from "@/lib/apiClient";

export const pickupLocationsApi = createPickupLocationsApi(apiClient);
