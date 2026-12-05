import request from "supertest";

import { prisma } from "#db/prisma.js";
import { BrandBusinessType, BrandVerificationStatus } from "#generated/prisma/enums.js";

import { testApp } from "./test-app.js";

export const APPROVAL_NOTE = "Checked against the registrar record; copy saved with the file.";

export const verificationBody = (overrides: Record<string, unknown> = {}) => ({
  legalName: "Example Business Pvt. Ltd.",
  businessType: BrandBusinessType.PRIVATE_LIMITED,
  registrationNumber: "REG-100",
  registrationAuthority: "Example Registrar",
  panNumber: "PAN-100",
  isVatRegistered: false,
  vatNumber: null,
  registeredAddress: "1 Example Street",
  representativeName: "Example Person",
  representativeRole: "Director",
  representativePhone: "9800000000",
  representativeEmail: "person@example.test",
  complaintContact: "complaints@example.test",
  returnTerms: "Returns within the stated period.",
  ...overrides,
});

export const giveBrandBusinessDetails = (
  brandId: string,
  status: BrandVerificationStatus = BrandVerificationStatus.SUBMITTED,
) =>
  prisma.brandVerification.upsert({
    where: { brandId },
    create: { ...verificationBody(), brandId, status },
    update: { status },
  });

export const saveVerification = (authHeader: string, overrides: Record<string, unknown> = {}) =>
  request(testApp)
    .put("/api/brand-compliance/me/verification")
    .set("Authorization", authHeader)
    .send(verificationBody(overrides));

export const readComplianceOverview = (authHeader: string) =>
  request(testApp).get("/api/brand-compliance/me").set("Authorization", authHeader);

export const readReviewDetail = (adminAuthHeader: string, brandId: string) =>
  request(testApp)
    .get(`/api/platform/brand-compliance/brands/${brandId}`)
    .set("Authorization", adminAuthHeader);

export const reviewVerification = (
  adminAuthHeader: string,
  brandId: string,
  decision: "approve" | "reject" | "reopen",
  body: Record<string, unknown>,
) =>
  request(testApp)
    .post(`/api/platform/brand-compliance/brands/${brandId}/${decision}`)
    .set("Authorization", adminAuthHeader)
    .send(body);

export const approveCurrentSubmission = async (adminAuthHeader: string, brandId: string) => {
  const detail = await readReviewDetail(adminAuthHeader, brandId);
  return reviewVerification(adminAuthHeader, brandId, "approve", {
    submittedAt: detail.body.data.verification.submittedAt,
    note: APPROVAL_NOTE,
  });
};

export const setSellingEnforcement = (adminAuthHeader: string, enforced: boolean) =>
  request(testApp)
    .put("/api/platform/brand-compliance/enforcement")
    .set("Authorization", adminAuthHeader)
    .send({ enforced });
