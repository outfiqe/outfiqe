import { describe, expect, it } from "vitest";

import type { DeliveryCoverage } from "../api/checkoutApi";
import {
  ADD_ADDRESS_FIRST_MESSAGE,
  describeDeliveryAvailability,
} from "./describeDeliveryAvailability";

const LALITPUR = { locationId: "location-lalitpur", label: "Lalitpur" };

const deliverable: DeliveryCoverage = {
  canDeliver: true,
  canPayCashOnDelivery: true,
  isAreaServed: true,
  undeliverableBrands: [],
  quote: null,
};
const settled = { isChecking: false, hasCheckFailed: false };

describe("describeDeliveryAvailability", () => {
  it("asks for a delivery address before payment can be chosen", () => {
    expect(describeDeliveryAvailability({ location: null, coverage: null, ...settled })).toEqual({
      canChoosePayment: false,
      blockedMessage: ADD_ADDRESS_FIRST_MESSAGE,
      isCashOnDeliveryOutsideArea: false,
    });
  });

  it("holds payment quietly while the address is being checked", () => {
    expect(
      describeDeliveryAvailability({
        location: LALITPUR,
        coverage: null,
        isChecking: true,
        hasCheckFailed: false,
      }),
    ).toMatchObject({ canChoosePayment: false, blockedMessage: null });
  });

  it("opens payment for an address every brand can be delivered to", () => {
    expect(
      describeDeliveryAvailability({ location: LALITPUR, coverage: deliverable, ...settled }),
    ).toEqual({ canChoosePayment: true, blockedMessage: null, isCashOnDeliveryOutsideArea: false });
  });

  it("names the brands it can't deliver to the address", () => {
    const { canChoosePayment, blockedMessage } = describeDeliveryAvailability({
      location: { locationId: "location-pokhara", label: "Pokhara" },
      coverage: {
        ...deliverable,
        canDeliver: false,
        canPayCashOnDelivery: false,
        undeliverableBrands: [
          { id: "brand-1", name: "Linen House" },
          { id: "brand-2", name: "Kathmandu Knits" },
        ],
      },
      ...settled,
    });

    expect(canChoosePayment).toBe(false);
    expect(blockedMessage).toBe(
      "We can't deliver items from Linen House, Kathmandu Knits to Pokhara yet. Remove them from your bag or choose another delivery address.",
    );
  });

  it("says Outfiqe doesn't deliver to the place when the area is not served", () => {
    expect(
      describeDeliveryAvailability({
        location: { locationId: "location-godawari", label: "Godawari, Lalitpur" },
        coverage: {
          ...deliverable,
          canDeliver: false,
          canPayCashOnDelivery: false,
          isAreaServed: false,
        },
        ...settled,
      }).blockedMessage,
    ).toBe("We don't deliver to Godawari, Lalitpur yet. Choose another delivery address.");
  });

  it("prefers the area message over naming brands when the whole area is not served", () => {
    expect(
      describeDeliveryAvailability({
        location: LALITPUR,
        coverage: {
          ...deliverable,
          canDeliver: false,
          isAreaServed: false,
          undeliverableBrands: [{ id: "brand-1", name: "Linen House" }],
        },
        ...settled,
      }).blockedMessage,
    ).toBe("We don't deliver to Lalitpur yet. Choose another delivery address.");
  });

  it("falls back to the area message when nothing names the undeliverable brands", () => {
    expect(
      describeDeliveryAvailability({
        location: LALITPUR,
        coverage: { ...deliverable, canDeliver: false },
        ...settled,
      }).blockedMessage,
    ).toBe("We don't deliver to Lalitpur yet. Choose another delivery address.");
  });

  it("keeps cash on delivery off where no partner collects cash", () => {
    expect(
      describeDeliveryAvailability({
        location: LALITPUR,
        coverage: { ...deliverable, canPayCashOnDelivery: false },
        ...settled,
      }),
    ).toMatchObject({ canChoosePayment: true, isCashOnDeliveryOutsideArea: true });
  });

  it("leaves payment open when the check fails, since the server checks again", () => {
    expect(
      describeDeliveryAvailability({
        location: LALITPUR,
        coverage: null,
        isChecking: false,
        hasCheckFailed: true,
      }).canChoosePayment,
    ).toBe(true);
  });
});
