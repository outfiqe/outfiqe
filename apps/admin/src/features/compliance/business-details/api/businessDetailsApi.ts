import type { PlatformBusinessDetails } from "@outfiqe/types";

import { apiClient } from "@/lib/apiClient";

import {
  type BusinessDetailsFormValues,
  businessDetailsResponseSchema,
} from "./businessDetailsSchemas";

const PATH = "/platform/business-details";

export const businessDetailsApi = {
  async get(): Promise<PlatformBusinessDetails> {
    const res = await apiClient.get<PlatformBusinessDetails>(PATH);
    return businessDetailsResponseSchema.parse(res.data);
  },

  async save(details: BusinessDetailsFormValues): Promise<PlatformBusinessDetails> {
    const res = await apiClient.put<PlatformBusinessDetails>(PATH, details);
    return businessDetailsResponseSchema.parse(res.data);
  },
};
