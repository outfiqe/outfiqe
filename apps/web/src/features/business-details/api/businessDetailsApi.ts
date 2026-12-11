import type { PlatformBusinessDetails } from "@outfiqe/types";

import { apiClient } from "@/shared/lib/apiClient";

export const businessDetailsApi = {
  async read(): Promise<PlatformBusinessDetails> {
    const res = await apiClient.get<PlatformBusinessDetails>("/business-details");
    return res.data;
  },
};
