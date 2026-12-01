import { describe, expect, it } from "vitest";

import { toAddressRequestBody } from "./toAddressRequestBody";

describe("toAddressRequestBody", () => {
  it("sends the chosen place's id in place of the display label", () => {
    expect(
      toAddressRequestBody({
        label: "Home",
        fullName: "Sita Devi",
        phone: "9811111111",
        address: "Jhamsikhel, Ward 3",
        location: { locationId: "location-1", label: "Godawari, Lalitpur" },
        landmark: "",
        isDefault: true,
      }),
    ).toEqual({
      label: "Home",
      fullName: "Sita Devi",
      phone: "9811111111",
      address: "Jhamsikhel, Ward 3",
      locationId: "location-1",
      landmark: "",
      isDefault: true,
    });
  });
});
