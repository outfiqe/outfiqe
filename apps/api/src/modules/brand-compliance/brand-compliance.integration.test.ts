import { randomUUID } from "node:crypto";

import { APPROVAL_NOTE_MAX_LENGTH, APPROVAL_NOTE_MIN_LENGTH } from "@outfiqe/utils";
import { addDays } from "date-fns/addDays";
import { subDays } from "date-fns/subDays";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  BrandApplicationStatus,
  BrandRole,
  MakesOwnPieces,
  PolicyDocumentType,
  ProductStatus,
} from "#generated/prisma/enums.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import {
  APPROVAL_NOTE,
  approveCurrentSubmission,
  readComplianceOverview,
  readReviewDetail,
  reviewVerification,
  saveVerification,
  setSellingEnforcement,
} from "#test/integration/brand-compliance-fixtures.js";
import { createPurchasableProduct } from "#test/integration/order-fixtures.js";
import {
  createSignedInBrandMember,
  publishPolicyVersion,
} from "#test/integration/policy-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import { uniquePhone } from "#test/integration/unique-values.js";

import { MAX_ACTIVE_DOCUMENTS, OUTSTANDING_REQUIREMENT } from "./brand-compliance.constants.js";
import { sellingHoldService } from "./selling-hold.service.js";

const PDF_BYTES = Buffer.from("%PDF-1.7 example document");

const uploadDocument = (
  authHeader: string,
  fileBytes: Buffer = PDF_BYTES,
  filename = "proof.pdf",
) =>
  request(testApp)
    .post("/api/brand-compliance/me/documents")
    .set("Authorization", authHeader)
    .field("kind", "BUSINESS_REGISTRATION")
    .attach("file", fileBytes, { filename, contentType: "application/pdf" });

const listAuditActions = async () => {
  const entries = await prisma.platformAuditLog.findMany({ select: { action: true } });
  return entries.map(({ action }) => action);
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GET /api/brand-compliance/me", () => {
  it("describes a brand that has not submitted anything yet", async () => {
    const owner = await createSignedInBrandMember();

    const overview = await readComplianceOverview(owner.authHeader);

    expect(overview.status).toBe(HTTP_STATUS.OK);
    expect(overview.body.data).toMatchObject({
      verification: null,
      documents: [],
      agreement: { pendingDocument: null, history: [] },
      commission: { exemptions: [] },
      settlement: { holdDays: 7 },
      selling: { isEnforced: false, isHeld: false, canSell: true, blockers: [] },
      outstandingRequirements: [OUTSTANDING_REQUIREMENT.VERIFICATION_NOT_SUBMITTED],
    });
  });

  it("shows the pending seller agreement and an upcoming commission exemption", async () => {
    const owner = await createSignedInBrandMember();
    const agreement = await publishPolicyVersion(PolicyDocumentType.SELLER_AGREEMENT);
    await prisma.brandCommissionExemption.create({
      data: {
        brandId: owner.brandId,
        startsAt: addDays(new Date(), 1),
        endsAt: addDays(new Date(), 10),
        reason: "Launch offer",
        createdById: owner.userId,
      },
    });

    const overview = await readComplianceOverview(owner.authHeader);

    expect(overview.body.data.agreement.pendingDocument).toMatchObject({
      versionId: agreement.id,
    });
    expect(overview.body.data.commission.exemptions).toMatchObject([{ isActive: false }]);
    expect(overview.body.data.commission.exemptions[0]).not.toHaveProperty("reason");
  });

  it("is only for the owner of a brand", async () => {
    const owner = await createSignedInBrandMember();
    const staff = await createSignedInBrandMember(BrandRole.STAFF, owner.brandId);
    const stranger = await createSignedInBrandMember(BrandRole.OWNER);
    await prisma.brandMembership.deleteMany({ where: { userId: stranger.userId } });

    const staffResponse = await readComplianceOverview(staff.authHeader);
    const strangerResponse = await readComplianceOverview(stranger.authHeader);

    expect(staffResponse.status).toBe(HTTP_STATUS.FORBIDDEN);
    expect(strangerResponse.status).toBe(HTTP_STATUS.NOT_FOUND);
  });
});

describe("brand verification", () => {
  it("is submitted, rejected with a reason, resubmitted, approved and reopened", async () => {
    const admin = await createAdminSession();
    const owner = await createSignedInBrandMember();

    const submitted = await saveVerification(owner.authHeader);
    const detail = await readReviewDetail(admin.authHeader, owner.brandId);
    const stale = await reviewVerification(admin.authHeader, owner.brandId, "approve", {
      submittedAt: subDays(new Date(), 1).toISOString(),
      note: APPROVAL_NOTE,
    });
    const rejected = await reviewVerification(admin.authHeader, owner.brandId, "reject", {
      submittedAt: detail.body.data.verification.submittedAt,
      reason: "The registration number does not match.",
    });
    const afterRejection = await readComplianceOverview(owner.authHeader);
    await saveVerification(owner.authHeader, { registrationNumber: "REG-101" });
    const approved = await approveCurrentSubmission(admin.authHeader, owner.brandId);
    const afterApproval = await readComplianceOverview(owner.authHeader);
    const reopened = await reviewVerification(admin.authHeader, owner.brandId, "reopen", {});
    const afterReopening = await readComplianceOverview(owner.authHeader);

    expect(submitted.body.data.verification.status).toBe("SUBMITTED");
    expect(stale.status).toBe(HTTP_STATUS.CONFLICT);
    expect(rejected.status).toBe(HTTP_STATUS.OK);
    expect(afterRejection.body.data.verification).toMatchObject({
      status: "REJECTED",
      rejectionReason: "The registration number does not match.",
    });
    expect(approved.status).toBe(HTTP_STATUS.OK);
    expect(afterApproval.body.data.outstandingRequirements).toEqual([]);
    expect(reopened.status).toBe(HTTP_STATUS.OK);
    expect(afterReopening.body.data.verification).toMatchObject({
      status: "SUBMITTED",
      reviewedAt: null,
    });
    expect(await listAuditActions()).toEqual(
      expect.arrayContaining([
        PLATFORM_AUDIT_ACTION.BRAND_VERIFICATION_APPROVED,
        PLATFORM_AUDIT_ACTION.BRAND_VERIFICATION_REJECTED,
        PLATFORM_AUDIT_ACTION.BRAND_VERIFICATION_REOPENED,
      ]),
    );
  });

  it("needs a note to approve, shows it only to the platform and clears it on reopening", async () => {
    const admin = await createAdminSession();
    const owner = await createSignedInBrandMember();
    await saveVerification(owner.authHeader);
    const detail = await readReviewDetail(admin.authHeader, owner.brandId);
    const { submittedAt } = detail.body.data.verification;
    const approveWith = (body: Record<string, unknown>) =>
      reviewVerification(admin.authHeader, owner.brandId, "approve", { submittedAt, ...body });

    const missing = await approveWith({});
    const blank = await approveWith({ note: " ".repeat(APPROVAL_NOTE_MIN_LENGTH) });
    const tooLong = await approveWith({ note: "a".repeat(APPROVAL_NOTE_MAX_LENGTH + 1) });
    await approveWith({ note: `  ${APPROVAL_NOTE}  ` });
    const approvedDetail = await readReviewDetail(admin.authHeader, owner.brandId);
    const brandView = await readComplianceOverview(owner.authHeader);
    const auditEntry = await prisma.platformAuditLog.findFirstOrThrow({
      where: { action: PLATFORM_AUDIT_ACTION.BRAND_VERIFICATION_APPROVED },
    });
    await reviewVerification(admin.authHeader, owner.brandId, "reopen", {});
    const reopenedDetail = await readReviewDetail(admin.authHeader, owner.brandId);

    expect([missing.status, blank.status, tooLong.status]).toEqual(
      Array(3).fill(HTTP_STATUS.UNPROCESSABLE_ENTITY),
    );
    expect(approvedDetail.body.data.verification).toMatchObject({
      status: "VERIFIED",
      approvalNote: APPROVAL_NOTE,
      reviewedByName: expect.any(String),
    });
    expect(brandView.body.data.verification).not.toHaveProperty("approvalNote");
    expect(brandView.body.data.verification).not.toHaveProperty("reviewedByName");
    expect(auditEntry.metadata).toMatchObject({ note: APPROVAL_NOTE });
    expect(reopenedDetail.body.data.verification.approvalNote).toBeNull();
  });

  it("only allows contact details and return terms to change once verified", async () => {
    const admin = await createAdminSession();
    const owner = await createSignedInBrandMember();
    await saveVerification(owner.authHeader);
    await approveCurrentSubmission(admin.authHeader, owner.brandId);

    const lockedChange = await saveVerification(owner.authHeader, { panNumber: "PAN-999" });
    const contactChange = await saveVerification(owner.authHeader, {
      returnTerms: "Updated return terms.",
    });

    expect(lockedChange.status).toBe(HTTP_STATUS.CONFLICT);
    expect(lockedChange.body.code).toBe("VERIFIED_DETAILS_LOCKED");
    expect(contactChange.body.data.verification).toMatchObject({
      status: "VERIFIED",
      returnTerms: "Updated return terms.",
      panNumber: "PAN-100",
    });
  });

  it("requires a VAT number for a VAT-registered business", async () => {
    const owner = await createSignedInBrandMember();

    const response = await saveVerification(owner.authHeader, { isVatRegistered: true });

    expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
  });

  it("refuses changes from a suspended brand", async () => {
    const owner = await createSignedInBrandMember();
    await prisma.brand.update({
      where: { id: owner.brandId },
      data: { accountStatus: "SUSPENDED", suspensionReason: "Under review" },
    });

    const change = await saveVerification(owner.authHeader);
    const overview = await readComplianceOverview(owner.authHeader);

    expect(change.body.code).toBe("BRAND_SUSPENDED");
    expect(overview.body.data.account).toMatchObject({
      status: "SUSPENDED",
      suspensionReason: "Under review",
    });
  });

  it("keeps the request successful when the selling hold refresh fails", async () => {
    const owner = await createSignedInBrandMember();
    vi.spyOn(sellingHoldService, "recompute").mockRejectedValue(new Error("database unavailable"));

    const response = await saveVerification(owner.authHeader);

    expect(response.status).toBe(HTTP_STATUS.OK);
  });

  it("lists brands by verification status, including those with none", async () => {
    const admin = await createAdminSession();
    const submitter = await createSignedInBrandMember();
    const silent = await createSignedInBrandMember();
    await saveVerification(submitter.authHeader);
    const list = (query: Record<string, string | number>) =>
      request(testApp)
        .get("/api/platform/brand-compliance/verifications")
        .query(query)
        .set("Authorization", admin.authHeader);

    const submitted = await list({ status: "SUBMITTED" });
    const missing = await list({ status: "NOT_SUBMITTED" });
    const firstPage = await list({ limit: 1 });

    expect(submitted.body.data.brands).toMatchObject([{ brandId: submitter.brandId }]);
    expect(missing.body.data.brands).toMatchObject([
      { brandId: silent.brandId, verificationStatus: null },
    ]);
    expect(firstPage.body.data.brands).toHaveLength(1);
    expect(firstPage.body.data.nextCursor).not.toBeNull();
  });

  it("answers 404 when reviewing an unknown brand or a brand with no submission", async () => {
    const admin = await createAdminSession();
    const owner = await createSignedInBrandMember();

    const unknown = await readReviewDetail(admin.authHeader, randomUUID());
    const nothingToReopen = await reviewVerification(admin.authHeader, owner.brandId, "reopen", {});

    expect(unknown.status).toBe(HTTP_STATUS.NOT_FOUND);
    expect(nothingToReopen.status).toBe(HTTP_STATUS.NOT_FOUND);
  });
});

describe("verification documents", () => {
  it("needs saved business details first", async () => {
    const owner = await createSignedInBrandMember();

    const response = await uploadDocument(owner.authHeader);

    expect(response.body.code).toBe("VERIFICATION_REQUIRED");
  });

  it("stores, lists, downloads and removes a document without exposing its content in lists", async () => {
    const admin = await createAdminSession();
    const owner = await createSignedInBrandMember();
    const otherOwner = await createSignedInBrandMember();
    await saveVerification(owner.authHeader);
    await saveVerification(otherOwner.authHeader);

    const added = await uploadDocument(owner.authHeader);
    const documentId = added.body.data.id;
    const listed = await request(testApp)
      .get("/api/brand-compliance/me/documents")
      .set("Authorization", owner.authHeader);
    const ownDownload = await request(testApp)
      .get(`/api/brand-compliance/me/documents/${documentId}`)
      .set("Authorization", owner.authHeader);
    const foreignDownload = await request(testApp)
      .get(`/api/brand-compliance/me/documents/${documentId}`)
      .set("Authorization", otherOwner.authHeader);
    const platformDownload = await request(testApp)
      .get(`/api/platform/brand-compliance/brands/${owner.brandId}/documents/${documentId}`)
      .set("Authorization", admin.authHeader);
    const removed = await request(testApp)
      .delete(`/api/brand-compliance/me/documents/${documentId}`)
      .set("Authorization", owner.authHeader);
    const downloadAfterRemoval = await request(testApp)
      .get(`/api/brand-compliance/me/documents/${documentId}`)
      .set("Authorization", owner.authHeader);

    expect(added.status).toBe(HTTP_STATUS.CREATED);
    expect(listed.body.data.documents).toMatchObject([
      { id: documentId, fileName: "proof.pdf", sizeBytes: PDF_BYTES.length },
    ]);
    expect(listed.body.data.documents[0]).not.toHaveProperty("content");
    expect(ownDownload.headers["content-type"]).toContain("application/pdf");
    expect(ownDownload.headers["content-disposition"]).toContain("attachment");
    expect(ownDownload.headers["cache-control"]).toContain("no-store");
    expect(foreignDownload.status).toBe(HTTP_STATUS.NOT_FOUND);
    expect(platformDownload.status).toBe(HTTP_STATUS.OK);
    expect(await listAuditActions()).toContain(
      PLATFORM_AUDIT_ACTION.BRAND_VERIFICATION_DOCUMENT_DOWNLOADED,
    );
    expect(removed.status).toBe(HTTP_STATUS.OK);
    expect(downloadAfterRemoval.status).toBe(HTTP_STATUS.NOT_FOUND);
  });

  it("refuses other file contents, oversized files and a missing file", async () => {
    const owner = await createSignedInBrandMember();
    await saveVerification(owner.authHeader);

    const disguised = await uploadDocument(owner.authHeader, Buffer.from("<!doctype html>"));
    const oversized = await uploadDocument(owner.authHeader, Buffer.alloc(5 * 1024 * 1024 + 1, 1));
    const empty = await request(testApp)
      .post("/api/brand-compliance/me/documents")
      .set("Authorization", owner.authHeader)
      .field("kind", "OTHER");

    expect(disguised.body.code).toBe("INVALID_FILE");
    expect(oversized.body.code).toBe("INVALID_FILE");
    expect(empty.body.code).toBe("NO_FILES");
  });

  it("caps the number of active documents and locks them once verified", async () => {
    const admin = await createAdminSession();
    const owner = await createSignedInBrandMember();
    await saveVerification(owner.authHeader);
    for (let uploaded = 0; uploaded < MAX_ACTIVE_DOCUMENTS; uploaded += 1) {
      await uploadDocument(owner.authHeader);
    }

    const overLimit = await uploadDocument(owner.authHeader);
    await approveCurrentSubmission(admin.authHeader, owner.brandId);
    const afterVerification = await uploadDocument(owner.authHeader);

    expect(overLimit.body.code).toBe("DOCUMENT_LIMIT_REACHED");
    expect(afterVerification.body.code).toBe("VERIFIED_DOCUMENTS_LOCKED");
  });
});

describe("selling requirements switch", () => {
  it("cannot be turned on before a seller agreement is published", async () => {
    const admin = await createAdminSession();

    const response = await setSellingEnforcement(admin.authHeader, true);

    expect(response.body.code).toBe("SELLER_AGREEMENT_NOT_PUBLISHED");
    expect(await sellingHoldService.isEnforced()).toBe(false);
  });

  it("reports how many active brands would be held and how many are", async () => {
    const admin = await createAdminSession();
    await createSignedInBrandMember();
    await publishPolicyVersion(PolicyDocumentType.SELLER_AGREEMENT);
    const readReadiness = () =>
      request(testApp)
        .get("/api/platform/brand-compliance/enforcement")
        .set("Authorization", admin.authHeader);

    const before = await readReadiness();
    const turnedOn = await setSellingEnforcement(admin.authHeader, true);
    const turnedOff = await setSellingEnforcement(admin.authHeader, false);

    expect(before.body.data).toMatchObject({
      isEnforced: false,
      isSellerAgreementPublished: true,
      activeBrandCount: 1,
      activeBrandsNotMeetingRequirementsCount: 1,
      heldActiveBrandCount: 0,
    });
    expect(turnedOn.body.data).toMatchObject({ isEnforced: true, heldActiveBrandCount: 1 });
    expect(turnedOff.body.data).toMatchObject({ isEnforced: false, heldActiveBrandCount: 0 });
    expect(await listAuditActions()).toContain(PLATFORM_AUDIT_ACTION.SELLING_REQUIREMENTS_CHANGED);
  });
});

describe("catalog and application reviews", () => {
  it("holds a newly approved brand when requirements are on, and records the approval", async () => {
    const admin = await createAdminSession();
    await publishPolicyVersion(PolicyDocumentType.SELLER_AGREEMENT);
    await setSellingEnforcement(admin.authHeader, true);
    const application = await prisma.brandApplication.create({
      data: {
        brandName: "Applicant Brand",
        contactName: "Applicant",
        email: `applicant-${randomUUID()}@outfiqe.test`,
        phone: uniquePhone(),
        instagram: "@applicant",
        makesOwnPieces: MakesOwnPieces.MAKES,
        status: BrandApplicationStatus.PENDING,
      },
    });

    const response = await request(testApp)
      .post(`/api/brand-applications/${application.id}/approve`)
      .set("Authorization", admin.authHeader);

    const brand = await prisma.brand.findUniqueOrThrow({
      where: { applicationId: application.id },
    });
    expect(response.body.data).toEqual({ isInviteDelivered: true });
    expect(brand.sellingHeldAt).not.toBeNull();
    expect(await listAuditActions()).toContain(PLATFORM_AUDIT_ACTION.BRAND_APPLICATION_APPROVED);
  });

  it("records product approval and rejection", async () => {
    const admin = await createAdminSession();
    const { product: first } = await createPurchasableProduct(1000);
    const { product: second } = await createPurchasableProduct(1000);
    await prisma.product.updateMany({ data: { status: ProductStatus.PENDING } });

    await request(testApp)
      .post(`/api/products/${first.id}/approve`)
      .set("Authorization", admin.authHeader);
    await request(testApp)
      .post(`/api/products/${second.id}/reject`)
      .set("Authorization", admin.authHeader);

    expect(await listAuditActions()).toEqual(
      expect.arrayContaining([
        PLATFORM_AUDIT_ACTION.PRODUCT_APPROVED,
        PLATFORM_AUDIT_ACTION.PRODUCT_REJECTED,
      ]),
    );
  });
});
