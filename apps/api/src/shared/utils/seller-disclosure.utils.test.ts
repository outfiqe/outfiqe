import { describe, expect, it } from "vitest";

import { BrandVerificationStatus } from "#generated/prisma/enums.js";

import { toSellerDisclosure } from "./seller-disclosure.utils.js";

const verification = {
  status: BrandVerificationStatus.VERIFIED,
  legalName: "Example Business",
  registeredAddress: "Example Street",
  panNumber: "PAN-1",
  isVatRegistered: true,
  vatNumber: "VAT-1",
  complaintContact: "complaints@example.com",
  returnTerms: "Example return terms",
  representativeName: "Example Person",
};

describe("toSellerDisclosure", () => {
  it("shares only the business fields of a verified seller", () => {
    expect(toSellerDisclosure(verification)).toEqual({
      legalName: "Example Business",
      registeredAddress: "Example Street",
      panNumber: "PAN-1",
      vatNumber: "VAT-1",
      complaintContact: "complaints@example.com",
      returnTerms: "Example return terms",
    });
  });

  it("leaves out the VAT number of a business not registered for VAT", () => {
    expect(toSellerDisclosure({ ...verification, isVatRegistered: false })?.vatNumber).toBeNull();
  });

  it.each([BrandVerificationStatus.SUBMITTED, BrandVerificationStatus.REJECTED])(
    "shares nothing while the verification is %s",
    (status) => {
      expect(toSellerDisclosure({ ...verification, status })).toBeNull();
    },
  );

  it("shares nothing when there is no verification", () => {
    expect(toSellerDisclosure(null)).toBeNull();
  });
});
