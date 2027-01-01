import { createBrandProductsApi } from "@outfiqe/client";

import { apiClient } from "@/shared/lib/apiClient";

export const brandProductsApi = createBrandProductsApi(apiClient);
