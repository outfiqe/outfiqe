import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DomainEvents, eventBus } from "#events/event-bus.js";

import { STAFF_PRICE_DROP_ALERT_RATIO } from "./product.constants.js";
import { announceSteepPriceDrop, isSteepPriceDrop } from "./product.price-alert.js";

const LIST_PRICE = 1_000;
const EXACTLY_AT_THRESHOLD = LIST_PRICE * (1 - STAFF_PRICE_DROP_ALERT_RATIO);
const JUST_PAST_THRESHOLD = EXACTLY_AT_THRESHOLD - 1;

const aPriceChange = (priceAfter: number) => ({
  brandId: "brand-id",
  actorUserId: "staff-id",
  productId: "product-id",
  productName: "Linen Shirt",
  priceBefore: LIST_PRICE,
  priceAfter,
});

describe("isSteepPriceDrop", () => {
  it("flags a drop of more than the alert ratio", () => {
    expect(isSteepPriceDrop(LIST_PRICE, JUST_PAST_THRESHOLD)).toBe(true);
  });

  it("does not flag a drop of exactly the alert ratio", () => {
    expect(isSteepPriceDrop(LIST_PRICE, EXACTLY_AT_THRESHOLD)).toBe(false);
  });

  it("does not flag a small drop, an unchanged price or a rise", () => {
    expect(isSteepPriceDrop(LIST_PRICE, LIST_PRICE - 1)).toBe(false);
    expect(isSteepPriceDrop(LIST_PRICE, LIST_PRICE)).toBe(false);
    expect(isSteepPriceDrop(LIST_PRICE, LIST_PRICE + 500)).toBe(false);
  });
});

describe("announceSteepPriceDrop", () => {
  beforeEach(() => {
    vi.spyOn(eventBus, "publish").mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("publishes the drop with the product and both prices", async () => {
    const priceChange = aPriceChange(JUST_PAST_THRESHOLD);

    await announceSteepPriceDrop(priceChange);

    expect(eventBus.publish).toHaveBeenCalledWith(
      DomainEvents.BRAND_STAFF_PRICE_DROPPED,
      priceChange,
    );
  });

  it("publishes nothing for a drop within the alert ratio", async () => {
    await announceSteepPriceDrop(aPriceChange(EXACTLY_AT_THRESHOLD));

    expect(eventBus.publish).not.toHaveBeenCalled();
  });
});
