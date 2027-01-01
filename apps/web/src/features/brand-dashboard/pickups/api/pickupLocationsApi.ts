import { createPickupLocationsApi } from "@outfiqe/client";

import { apiClient } from "@/shared/lib/apiClient";

export const pickupLocationsApi = createPickupLocationsApi(apiClient);
