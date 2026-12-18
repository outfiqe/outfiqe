import { describe, expect, it } from "vitest";

import { PaymentMethod } from "../api/checkoutSchemas";
import { toCheckoutRequestBody } from "./toCheckoutRequestBody";

describe("toCheckoutRequestBody", () => {
  it("sends the chosen place's id and leaves the display label out", () => {
    expect(
      toCheckoutRequestBody({
        fullName: "Sita Devi",
        phone: "9811111111",
        address: "Jhamsikhel, Ward 3",
        location: { locationId: "location-1", label: "Godawari, Lalitpur" },
        landmark: "",
        paymentMethod: PaymentMethod.COD,
      }),
    ).toEqual({
      fullName: "Sita Devi",
      phone: "9811111111",
      address: "Jhamsikhel, Ward 3",
      locationId: "location-1",
      landmark: "",
      paymentMethod: PaymentMethod.COD,
    });
  });
});
