import { createBrandProductsApi } from "@outfiqe/client";

import { apiClient } from "@/lib/apiClient";

export const brandProductsApi = createBrandProductsApi(apiClient);
