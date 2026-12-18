import { useApiMutation } from "@outfiqe/hooks";

import { brandOutfitOffersApi } from "../api/brandOutfitOffersApi";
import { BRAND_OUTFIT_OFFERS_QUERY_KEY } from "./useBrandOutfitOffers";

export const useCancelBrandOutfitOffer = () =>
  useApiMutation({
    mutationFn: (offerId: string) => brandOutfitOffersApi.cancel(offerId),
    invalidateKeys: [BRAND_OUTFIT_OFFERS_QUERY_KEY],
    successMessage: "Offer cancelled. The refund is on its way.",
  });
