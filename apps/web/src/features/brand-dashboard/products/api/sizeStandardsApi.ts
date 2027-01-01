import { createSizeStandardsApi } from "@outfiqe/client";

import { apiClient } from "@/shared/lib/apiClient";

export const sizeStandardsApi = createSizeStandardsApi(apiClient);
