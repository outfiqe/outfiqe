import { describe, expect, it } from "vitest";

import { PaymentMethod } from "#generated/prisma/enums.js";

import type { DeliveryZoneFeeValues } from "./delivery-zone.types.js";
import { calculateDeliveryCharges, pickZoneForLocationChain } from "./delivery-zone.utils.js";

const feeValues: DeliveryZoneFeeValues = {
  standardDeliveryFee: 100,
  freeDeliveryThreshold: 5000,
  codHandlingFee: 50,
};

const BELOW_THRESHOLD_SUBTOTAL = 4999;
const AT_THRESHOLD_SUBTOTAL = 5000;
const ABOVE_THRESHOLD_SUBTOTAL = 5001;
const EMPTY_SUBTOTAL = 0;

const chargesFor = (
  subtotal: number,
  paymentMethod: PaymentMethod | null,
  waivesDeliveryFeeOnEmptySubtotal = false,
) =>
  calculateDeliveryCharges({
    feeValues,
    subtotal,
    paymentMethod,
    waivesDeliveryFeeOnEmptySubtotal,
  });

describe("calculateDeliveryCharges", () => {
  it("charges the standard fee below the free-delivery threshold", () => {
    expect(chargesFor(BELOW_THRESHOLD_SUBTOTAL, PaymentMethod.ESEWA).deliveryFee).toBe(100);
  });

  it("makes delivery free at the threshold", () => {
    expect(chargesFor(AT_THRESHOLD_SUBTOTAL, PaymentMethod.ESEWA).deliveryFee).toBe(0);
  });

  it("makes delivery free above the threshold", () => {
    expect(chargesFor(ABOVE_THRESHOLD_SUBTOTAL, PaymentMethod.ESEWA).deliveryFee).toBe(0);
  });

  it("adds the cash-on-delivery fee only for cash on delivery", () => {
    expect(chargesFor(BELOW_THRESHOLD_SUBTOTAL, PaymentMethod.COD).codFee).toBe(50);
    expect(chargesFor(BELOW_THRESHOLD_SUBTOTAL, PaymentMethod.ESEWA).codFee).toBe(0);
    expect(chargesFor(BELOW_THRESHOLD_SUBTOTAL, null).codFee).toBe(0);
  });

  it("charges the standard fee on an empty subtotal the way checkout does", () => {
    expect(chargesFor(EMPTY_SUBTOTAL, PaymentMethod.COD).deliveryFee).toBe(100);
  });

  it("waives the delivery fee on an empty subtotal the way the cart does", () => {
    expect(chargesFor(EMPTY_SUBTOTAL, null, true).deliveryFee).toBe(0);
  });

  it("makes delivery free on an empty subtotal when the threshold is zero", () => {
    const freeEverywhere = { ...feeValues, freeDeliveryThreshold: 0 };
    expect(
      calculateDeliveryCharges({
        feeValues: freeEverywhere,
        subtotal: EMPTY_SUBTOTAL,
        paymentMethod: null,
        waivesDeliveryFeeOnEmptySubtotal: false,
      }).deliveryFee,
    ).toBe(0);
  });
});

describe("pickZoneForLocationChain", () => {
  const areaId = "area";
  const municipalityId = "municipality";
  const districtId = "district";
  const provinceId = "province";
  const chainIds = [areaId, municipalityId, districtId, provinceId];

  it("gives an area the zone of its municipality", () => {
    const zone = pickZoneForLocationChain(chainIds, [
      { locationId: municipalityId, zone: "municipality-zone" },
    ]);
    expect(zone).toBe("municipality-zone");
  });

  it("prefers a municipality's own zone over its district's zone", () => {
    const zone = pickZoneForLocationChain(chainIds, [
      { locationId: districtId, zone: "district-zone" },
      { locationId: municipalityId, zone: "municipality-zone" },
    ]);
    expect(zone).toBe("municipality-zone");
  });

  it("prefers the area's own zone over every ancestor", () => {
    const zone = pickZoneForLocationChain(chainIds, [
      { locationId: municipalityId, zone: "municipality-zone" },
      { locationId: areaId, zone: "area-zone" },
    ]);
    expect(zone).toBe("area-zone");
  });

  it("falls back to a district zone when the municipality has none", () => {
    const zone = pickZoneForLocationChain(chainIds, [
      { locationId: districtId, zone: "district-zone" },
    ]);
    expect(zone).toBe("district-zone");
  });

  it("returns nothing when no ancestor is priced", () => {
    expect(pickZoneForLocationChain(chainIds, [])).toBeNull();
  });
});
