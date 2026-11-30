import { describe, expect, it } from "vitest";

import {
  ADD_ADDRESS_FIRST_MESSAGE,
  describeDeliveryAvailability,
} from "./describeDeliveryAvailability";

const deliverable = { canDeliver: true, canPayCashOnDelivery: true, undeliverableBrands: [] };
const settled = { isChecking: false, hasCheckFailed: false };

describe("describeDeliveryAvailability", () => {
  it("asks for a delivery address before payment can be chosen", () => {
    expect(describeDeliveryAvailability({ city: "  ", coverage: null, ...settled })).toEqual({
      canChoosePayment: false,
      blockedMessage: ADD_ADDRESS_FIRST_MESSAGE,
      isCashOnDeliveryOutsideArea: false,
    });
  });

  it("holds payment quietly while the address is being checked", () => {
    expect(
      describeDeliveryAvailability({
        city: "Lalitpur",
        coverage: null,
        isChecking: true,
        hasCheckFailed: false,
      }),
    ).toMatchObject({ canChoosePayment: false, blockedMessage: null });
  });

  it("opens payment for an address every brand can be delivered to", () => {
    expect(
      describeDeliveryAvailability({ city: "Lalitpur", coverage: deliverable, ...settled }),
    ).toEqual({ canChoosePayment: true, blockedMessage: null, isCashOnDeliveryOutsideArea: false });
  });

  it("names the brands it can't deliver to the address", () => {
    const { canChoosePayment, blockedMessage } = describeDeliveryAvailability({
      city: "Pokhara",
      coverage: {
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

  it("says when Outfiqe doesn't deliver to the city at all", () => {
    expect(
      describeDeliveryAvailability({
        city: "Nowhere",
        coverage: { canDeliver: false, canPayCashOnDelivery: false, undeliverableBrands: [] },
        ...settled,
      }).blockedMessage,
    ).toBe("We don't deliver to Nowhere yet. Choose another delivery address.");
  });

  it("keeps cash on delivery off where no partner collects cash", () => {
    expect(
      describeDeliveryAvailability({
        city: "Lalitpur",
        coverage: { ...deliverable, canPayCashOnDelivery: false },
        ...settled,
      }),
    ).toMatchObject({ canChoosePayment: true, isCashOnDeliveryOutsideArea: true });
  });

  it("leaves payment open when the check fails, since the server checks again", () => {
    expect(
      describeDeliveryAvailability({
        city: "Lalitpur",
        coverage: null,
        isChecking: false,
        hasCheckFailed: true,
      }).canChoosePayment,
    ).toBe(true);
  });
});
