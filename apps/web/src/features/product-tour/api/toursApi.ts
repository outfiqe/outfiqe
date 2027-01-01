import { createToursApi } from "@outfiqe/client";

import { apiClient } from "@/shared/lib/apiClient";

export const toursApi = createToursApi(apiClient);
