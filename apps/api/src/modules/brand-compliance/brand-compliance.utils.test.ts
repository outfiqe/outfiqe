import { describe, expect, it } from "vitest";

import {
  AccountStatus,
  BrandBusinessType,
  BrandVerificationStatus,
} from "#generated/prisma/enums.js";

import { OUTSTANDING_REQUIREMENT, SELLING_BLOCKER } from "./brand-compliance.constants.js";
import {
  changesLockedDetails,
  detectDocumentMimeType,
  listOutstandingRequirements,
  listSellingBlockers,
  toStoredDocumentName,
  toVerificationDetails,
} from "./brand-compliance.utils.js";

const details = toVerificationDetails({
  legalName: "Example Business",
  businessType: BrandBusinessType.PARTNERSHIP,
  registrationNumber: "REG-1",
  registrationAuthority: "Example Registrar",
  panNumber: "PAN-1",
  isVatRegistered: false,
  vatNumber: "VAT-IGNORED",
  registeredAddress: "Example Street",
  representativeName: "Example Person",
  representativeRole: "Partner",
  representativePhone: "9800000000",
  representativeEmail: "person@example.test",
  complaintContact: "complaints@example.test",
  returnTerms: "Returns within the stated period.",
});

describe("detectDocumentMimeType", () => {
  it("recognises a PDF and an image by their first bytes", () => {
    expect(detectDocumentMimeType(Buffer.from("%PDF-1.7 body"))).toBe("application/pdf");
    expect(detectDocumentMimeType(Buffer.from("89504e470d0a1a0a", "hex"))).toBe("image/png");
  });

  it("refuses anything else, whatever it is called", () => {
    expect(detectDocumentMimeType(Buffer.from("<!doctype html>"))).toBeNull();
    expect(detectDocumentMimeType(Buffer.alloc(0))).toBeNull();
  });
});

describe("toStoredDocumentName", () => {
  it("keeps the base name and gives it the extension of the detected type", () => {
    expect(toStoredDocumentName("..\\folder/certificate\n.exe", "application/pdf")).toBe(
      "certificate.pdf",
    );
  });

  it("falls back to a default when nothing usable is left", () => {
    expect(toStoredDocumentName(".png", "image/png")).toBe("document.png");
  });
});

describe("verification details", () => {
  it("drops the VAT number of a business that is not VAT registered", () => {
    expect(details.vatNumber).toBeNull();
  });

  it("treats contact changes as allowed and identity changes as locked", () => {
    expect(changesLockedDetails(details, { ...details, returnTerms: "New terms." })).toBe(false);
    expect(changesLockedDetails(details, { ...details, panNumber: "PAN-2" })).toBe(true);
  });
});

describe("listOutstandingRequirements", () => {
  it.each([
    [null, OUTSTANDING_REQUIREMENT.VERIFICATION_NOT_SUBMITTED],
    [BrandVerificationStatus.SUBMITTED, OUTSTANDING_REQUIREMENT.VERIFICATION_AWAITING_REVIEW],
    [BrandVerificationStatus.REJECTED, OUTSTANDING_REQUIREMENT.VERIFICATION_REJECTED],
  ])("names what is missing for status %s", (status, requirement) => {
    expect(listOutstandingRequirements(status, false)).toEqual([requirement]);
  });

  it("lists only the agreement for a verified brand that has not accepted it", () => {
    expect(listOutstandingRequirements(BrandVerificationStatus.VERIFIED, true)).toEqual([
      OUTSTANDING_REQUIREMENT.SELLER_AGREEMENT_NOT_ACCEPTED,
    ]);
    expect(listOutstandingRequirements(BrandVerificationStatus.VERIFIED, false)).toEqual([]);
  });
});

describe("listSellingBlockers", () => {
  it("is empty for an active brand that is not held", () => {
    expect(
      listSellingBlockers({ accountStatus: AccountStatus.ACTIVE, sellingHeldAt: null }),
    ).toEqual([]);
  });

  it("reports suspension and a hold together", () => {
    expect(
      listSellingBlockers({ accountStatus: AccountStatus.SUSPENDED, sellingHeldAt: new Date() }),
    ).toEqual([SELLING_BLOCKER.ACCOUNT_SUSPENDED, SELLING_BLOCKER.REQUIREMENTS_OUTSTANDING]);
  });
});
