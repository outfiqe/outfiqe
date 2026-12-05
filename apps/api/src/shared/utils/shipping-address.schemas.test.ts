import { describe, expect, it } from "vitest";

import { shippingAddressSchema } from "./shipping-address.schemas.js";

const validAddress = {
  fullName: "Test Buyer",
  phone: "9820000000",
  address: "123 Test Street",
  locationId: "0f1e2d3c-4b5a-4968-8a7b-6c5d4e3f2a1b",
};

describe("shippingAddressSchema phone", () => {
  it("keeps a valid mobile number as typed digits", () => {
    expect(shippingAddressSchema.parse(validAddress).phone).toBe("9820000000");
  });

  it("strips spaces and dashes before checking", () => {
    expect(shippingAddressSchema.parse({ ...validAddress, phone: " 98 2000-0000 " }).phone).toBe(
      "9820000000",
    );
  });

  it("accepts a +977 or 977 country prefix and stores the ten digit number", () => {
    expect(shippingAddressSchema.parse({ ...validAddress, phone: "+977 9820000000" }).phone).toBe(
      "9820000000",
    );
    expect(shippingAddressSchema.parse({ ...validAddress, phone: "9779820000000" }).phone).toBe(
      "9820000000",
    );
  });

  it("rejects a nine digit number and malformed country-code forms riders cannot dial", () => {
    expect(
      shippingAddressSchema.safeParse({ ...validAddress, phone: "+977982000000" }).success,
    ).toBe(false);
    expect(shippingAddressSchema.safeParse({ ...validAddress, phone: "982000000" }).success).toBe(
      false,
    );
  });
});

describe("shippingAddressSchema locationId", () => {
  it("requires a location id", () => {
    const { locationId: _omitted, ...withoutLocation } = validAddress;

    expect(shippingAddressSchema.safeParse(withoutLocation).success).toBe(false);
  });

  it("rejects a location id that isn't a uuid", () => {
    expect(
      shippingAddressSchema.safeParse({ ...validAddress, locationId: "Kathmandu" }).success,
    ).toBe(false);
  });
});
