import { apiClient } from "@/lib/apiClient";

import {
  type BrandOutfitOffer,
  brandOutfitOfferSchema,
  type BrandOutfitOffersPage,
  brandOutfitOffersPageSchema,
} from "./brandOutfitOffersSchemas";

const OUTFIT_OFFERS_PATH = "/outfit-offers";

export const brandOutfitOffersApi = {
  async listSent(cursor?: string): Promise<BrandOutfitOffersPage> {
    const res = await apiClient.get<BrandOutfitOffersPage>(`${OUTFIT_OFFERS_PATH}/sent`, {
      params: { cursor },
    });
    return brandOutfitOffersPageSchema.parse(res.data);
  },

  async cancel(offerId: string): Promise<BrandOutfitOffer> {
    const res = await apiClient.post<BrandOutfitOffer>(`${OUTFIT_OFFERS_PATH}/${offerId}/cancel`);
    return brandOutfitOfferSchema.parse(res.data);
  },
};
