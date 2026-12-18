import { DomainEvents, eventBus } from "#events/event-bus.js";

import { STAFF_PRICE_DROP_ALERT_RATIO } from "./product.constants.js";

type SteepPriceDropCheck = {
  brandId: string;
  actorUserId: string;
  productId: string;
  productName: string;
  priceBefore: number;
  priceAfter: number;
};

export const isSteepPriceDrop = (priceBefore: number, priceAfter: number): boolean =>
  priceBefore - priceAfter > priceBefore * STAFF_PRICE_DROP_ALERT_RATIO;

export const announceSteepPriceDrop = async (check: SteepPriceDropCheck): Promise<void> => {
  if (!isSteepPriceDrop(check.priceBefore, check.priceAfter)) return;
  await eventBus.publish(DomainEvents.BRAND_STAFF_PRICE_DROPPED, check);
};
