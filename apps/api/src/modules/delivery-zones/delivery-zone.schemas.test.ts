import { describe, expect, it } from "vitest";

import {
  createDeliveryZoneSchema,
  quoteDeliveryQuerySchema,
  updateDeliveryZoneSchema,
} from "./delivery-zone.schemas.js";

const validZone = {
  name: "Kathmandu Valley",
  standardDeliveryFee: 100,
  freeDeliveryThreshold: 5000,
  codHandlingFee: 0,
};

describe("createDeliveryZoneSchema", () => {
  it("defaults to the platform country and no delivery days", () => {
    expect(createDeliveryZoneSchema.parse(validZone)).toMatchObject({
      countryCode: "NP",
      minDeliveryDays: null,
      maxDeliveryDays: null,
    });
  });

  it("accepts a delivery-day range", () => {
    expect(
      createDeliveryZoneSchema.safeParse({ ...validZone, minDeliveryDays: 1, maxDeliveryDays: 2 })
        .success,
    ).toBe(true);
  });

  it("rejects a range where the shortest is longer than the longest", () => {
    expect(
      createDeliveryZoneSchema.safeParse({ ...validZone, minDeliveryDays: 3, maxDeliveryDays: 2 })
        .success,
    ).toBe(false);
  });

  it("rejects setting only one end of the range", () => {
    expect(createDeliveryZoneSchema.safeParse({ ...validZone, minDeliveryDays: 1 }).success).toBe(
      false,
    );
  });

  it("rejects a country Outfiqe does not operate in", () => {
    expect(createDeliveryZoneSchema.safeParse({ ...validZone, countryCode: "US" }).success).toBe(
      false,
    );
  });
});

describe("updateDeliveryZoneSchema", () => {
  it("accepts an update that leaves the delivery days alone", () => {
    expect(updateDeliveryZoneSchema.safeParse({ name: "Valley" }).success).toBe(true);
  });

  it("accepts clearing both delivery days", () => {
    expect(
      updateDeliveryZoneSchema.safeParse({ minDeliveryDays: null, maxDeliveryDays: null }).success,
    ).toBe(true);
  });

  it("rejects clearing only one delivery day", () => {
    expect(
      updateDeliveryZoneSchema.safeParse({ minDeliveryDays: null, maxDeliveryDays: 2 }).success,
    ).toBe(false);
  });
});

describe("zone location ids", () => {
  const firstLocationId = "6f1b1c0e-3c53-4d7e-9a25-0d4b5d2f9a11";
  const secondLocationId = "7a2c2d1f-4d64-4e8f-8b36-1e5c6e3a0b22";

  it("defaults to no priced locations on create", () => {
    expect(createDeliveryZoneSchema.parse(validZone).locationIds).toEqual([]);
  });

  it("rejects a location listed twice", () => {
    expect(
      createDeliveryZoneSchema.safeParse({
        ...validZone,
        locationIds: [firstLocationId, firstLocationId],
      }).success,
    ).toBe(false);
  });

  it("rejects ids that are not uuids", () => {
    expect(updateDeliveryZoneSchema.safeParse({ locationIds: ["Kathmandu"] }).success).toBe(false);
  });

  it("leaves locations untouched on update when not sent", () => {
    expect(updateDeliveryZoneSchema.parse({ name: "Valley" }).locationIds).toBeUndefined();
    expect(
      updateDeliveryZoneSchema.parse({ locationIds: [firstLocationId, secondLocationId] })
        .locationIds,
    ).toHaveLength(2);
  });
});

describe("quoteDeliveryQuerySchema", () => {
  const locationId = "6f1b1c0e-3c53-4d7e-9a25-0d4b5d2f9a11";

  it("coerces the subtotal from the query string", () => {
    expect(quoteDeliveryQuerySchema.parse({ locationId, subtotal: "2500" }).subtotal).toBe(2500);
  });

  it("rejects a negative or fractional subtotal", () => {
    expect(quoteDeliveryQuerySchema.safeParse({ locationId, subtotal: "-1" }).success).toBe(false);
    expect(quoteDeliveryQuerySchema.safeParse({ locationId, subtotal: "1.5" }).success).toBe(false);
  });

  it("rejects an unknown payment method", () => {
    expect(
      quoteDeliveryQuerySchema.safeParse({ locationId, subtotal: "100", paymentMethod: "BARTER" })
        .success,
    ).toBe(false);
  });
});
