import { describe, expect, it } from "vitest";

import {
  toVerificationDetails,
  toVerificationFormValues,
  verificationSchema,
} from "./verification.schema";

const filledValues = {
  ...toVerificationFormValues(null),
  legalName: "Sample Shop",
  registrationNumber: "1",
  registrationAuthority: "Office",
  panNumber: "2",
  registeredAddress: "Somewhere",
  representativeName: "Sample Person",
  representativeRole: "Owner",
  representativePhone: "9812345678",
  representativeEmail: "person@example.com",
  complaintContact: "complaints@example.com",
  returnTerms: "Returns within the window",
};

describe("verificationSchema", () => {
  it("asks for the VAT number of a VAT-registered business", () => {
    const parsed = verificationSchema.safeParse({ ...filledValues, isVatRegistered: true });

    expect(parsed.error?.issues.map(({ path }) => path.join("."))).toEqual(["vatNumber"]);
  });

  it("sends no VAT number for a business that is not registered", () => {
    expect(toVerificationDetails({ ...filledValues, vatNumber: "9" }).vatNumber).toBeNull();
  });
});
