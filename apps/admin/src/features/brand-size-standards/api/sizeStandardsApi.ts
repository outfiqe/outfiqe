import { createSizeStandardsApi } from "@outfiqe/client";

import { apiClient } from "@/lib/apiClient";

export const sizeStandardsApi = createSizeStandardsApi(apiClient);
