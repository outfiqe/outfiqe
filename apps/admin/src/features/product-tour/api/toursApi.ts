import { createToursApi } from "@outfiqe/client";

import { apiClient } from "@/lib/apiClient";

export const toursApi = createToursApi(apiClient);
