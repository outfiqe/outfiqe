import { randomUUID } from "node:crypto";

import { addDays } from "date-fns/addDays";
import { subDays } from "date-fns/subDays";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import {
  BrandRole,
  CreatorStatus,
  PolicyAcceptanceSource,
  PolicyDocumentType,
  PolicyVersionStatus,
  UserRole,
} from "#generated/prisma/enums.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import {
  createSignedInBrandMember,
  createSignedInUser,
  publishPolicyVersion,
  publishUserAgreements,
} from "#test/integration/policy-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const accept = (authHeader: string, body: Record<string, unknown>) =>
  request(testApp).post("/api/policies/me/acceptances").set("Authorization", authHeader).send(body);

const readStatus = (authHeader: string) =>
  request(testApp).get("/api/policies/me/status").set("Authorization", authHeader);

const pendingTypes = (pendingDocuments: { documentType: string }[]) =>
  pendingDocuments.map(({ documentType }) => documentType);

describe("public documents", () => {
  it("lists only the versions in effect and keeps older ones readable", async () => {
    await publishPolicyVersion(PolicyDocumentType.TERMS_OF_SERVICE, { versionNumber: 1 });
    await publishPolicyVersion(PolicyDocumentType.TERMS_OF_SERVICE, { versionNumber: 2 });
    await publishPolicyVersion(PolicyDocumentType.TERMS_OF_SERVICE, {
      versionNumber: 3,
      effectiveAt: addDays(new Date(), 7),
    });

    const current = await request(testApp).get("/api/policies/current");
    const byType = await request(testApp).get("/api/policies/TERMS_OF_SERVICE");
    const history = await request(testApp)
      .get("/api/policies/TERMS_OF_SERVICE/versions")
      .query({ limit: 2 });
    const olderPage = await request(testApp)
      .get("/api/policies/TERMS_OF_SERVICE/versions")
      .query({ limit: 2, cursor: history.body.data.nextCursor });
    const firstVersion = await request(testApp).get("/api/policies/TERMS_OF_SERVICE/versions/1");

    expect(current.body.data.versions).toMatchObject([{ versionNumber: 2 }]);
    expect(current.body.data.versions[0]).not.toHaveProperty("createdById");
    expect(byType.body.data).toMatchObject({ versionNumber: 2, body: expect.any(String) });
    expect(history.body.data.versions).toMatchObject([{ versionNumber: 3 }, { versionNumber: 2 }]);
    expect(olderPage.body.data).toMatchObject({
      versions: [{ versionNumber: 1 }],
      nextCursor: null,
    });
    expect(firstVersion.body.data).toMatchObject({ versionNumber: 1, body: expect.any(String) });
  });

  it("returns an empty list and a 404 while nothing is published", async () => {
    const current = await request(testApp).get("/api/policies/current");
    const byType = await request(testApp).get("/api/policies/PRIVACY_POLICY");
    const unknownType = await request(testApp).get("/api/policies/NOT_A_DOCUMENT");

    expect(current.body.data.versions).toEqual([]);
    expect(byType.status).toBe(404);
    expect(unknownType.status).toBe(422);
  });
});

describe("a signed-in account's agreements", () => {
  it("lists pending documents, records acceptance once and clears them", async () => {
    const versionIds = await publishUserAgreements();
    const { userId, authHeader } = await createSignedInUser();

    const before = await readStatus(authHeader);
    const accepted = await accept(authHeader, { versionIds }).set("User-Agent", "x".repeat(900));
    const repeated = await accept(authHeader, { versionIds });
    const history = await request(testApp)
      .get("/api/policies/me/acceptances")
      .query({ limit: 1 })
      .set("Authorization", authHeader);

    expect(pendingTypes(before.body.data.pendingDocuments)).toEqual([
      PolicyDocumentType.TERMS_OF_SERVICE,
      PolicyDocumentType.PRIVACY_POLICY,
    ]);
    expect(accepted.body.data.pendingDocuments).toEqual([]);
    expect(repeated.status).toBe(200);
    expect(history.body.data.acceptances).toHaveLength(1);
    expect(history.body.data.nextCursor).not.toBeNull();

    const stored = await prisma.policyAcceptance.findMany({ where: { userId } });
    expect(stored).toHaveLength(2);
    expect(stored[0]).toMatchObject({ source: PolicyAcceptanceSource.PROMPT, brandId: null });
    expect(stored[0]?.ipAddress).toBeTruthy();
    expect(stored[0]?.userAgent).toHaveLength(512);
  });

  it("asks again only when a newer effective version requires it", async () => {
    const first = await publishPolicyVersion(PolicyDocumentType.TERMS_OF_SERVICE);
    const { authHeader } = await createSignedInUser();
    await accept(authHeader, { versionIds: [first.id] });

    await publishPolicyVersion(PolicyDocumentType.TERMS_OF_SERVICE, { versionNumber: 2 });
    const afterMinorChange = await readStatus(authHeader);
    const upcoming = await publishPolicyVersion(PolicyDocumentType.TERMS_OF_SERVICE, {
      versionNumber: 3,
      requiresReacceptance: true,
      effectiveAt: addDays(new Date(), 7),
    });
    const beforeItTakesEffect = await readStatus(authHeader);
    const acceptedEarly = await accept(authHeader, { versionIds: [upcoming.id] });
    await publishPolicyVersion(PolicyDocumentType.PRIVACY_POLICY, { requiresReacceptance: true });
    const afterNewDocument = await readStatus(authHeader);

    expect(afterMinorChange.body.data.pendingDocuments).toEqual([]);
    expect(beforeItTakesEffect.body.data.pendingDocuments).toEqual([]);
    expect(acceptedEarly.status).toBe(200);
    expect(pendingTypes(afterNewDocument.body.data.pendingDocuments)).toEqual([
      PolicyDocumentType.PRIVACY_POLICY,
    ]);
  });

  it("refuses a superseded, informational or unknown version", async () => {
    const superseded = await publishPolicyVersion(PolicyDocumentType.TERMS_OF_SERVICE);
    await publishPolicyVersion(PolicyDocumentType.TERMS_OF_SERVICE, {
      versionNumber: 2,
      requiresReacceptance: true,
    });
    const informational = await publishPolicyVersion(PolicyDocumentType.COOKIE_POLICY);
    const { authHeader } = await createSignedInUser();

    for (const versionId of [superseded.id, informational.id, randomUUID()]) {
      const response = await accept(authHeader, { versionIds: [versionId] });
      expect(response.status).toBe(400);
      expect(response.body.code).toBe("POLICY_VERSION_NOT_ACCEPTABLE");
    }
  });

  it("does not subject platform accounts to user documents", async () => {
    const versionIds = await publishUserAgreements();
    const rider = await createSignedInUser(UserRole.RIDER);

    const status = await readStatus(rider.authHeader);
    const attempt = await accept(rider.authHeader, { versionIds });

    expect(status.body.data.pendingDocuments).toEqual([]);
    expect(attempt.status).toBe(400);
  });

  it("shows creator terms to applicants and approved creators only", async () => {
    await publishPolicyVersion(PolicyDocumentType.CREATOR_TERMS);
    const { userId, authHeader } = await createSignedInUser();

    const asShopper = await readStatus(authHeader);
    await prisma.user.update({
      where: { id: userId },
      data: { creatorStatus: CreatorStatus.PENDING },
    });
    const asApplicant = await readStatus(authHeader);

    expect(asShopper.body.data.pendingDocuments).toEqual([]);
    expect(pendingTypes(asApplicant.body.data.pendingDocuments)).toEqual([
      PolicyDocumentType.CREATOR_TERMS,
    ]);
  });

  it("requires sign-in", async () => {
    const response = await request(testApp).get("/api/policies/me/status");

    expect(response.status).toBe(401);
  });
});

describe("the seller agreement", () => {
  it("is accepted by the brand owner with a signatory and covers the whole brand", async () => {
    const agreement = await publishPolicyVersion(PolicyDocumentType.SELLER_AGREEMENT);
    const owner = await createSignedInBrandMember();
    const staff = await createSignedInBrandMember(BrandRole.STAFF, owner.brandId);
    const signatory = { signatoryName: "Asha Rai", signatoryRole: "Director" };

    const byStaff = await accept(staff.authHeader, { versionIds: [agreement.id], ...signatory });
    const withoutSignatory = await accept(owner.authHeader, { versionIds: [agreement.id] });
    const byOwner = await accept(owner.authHeader, { versionIds: [agreement.id], ...signatory });
    const staffStatus = await readStatus(staff.authHeader);

    expect(byStaff.status).toBe(403);
    expect(byStaff.body.code).toBe("BRAND_OWNER_REQUIRED");
    expect(withoutSignatory.status).toBe(422);
    expect(withoutSignatory.body.code).toBe("SIGNATORY_REQUIRED");
    expect(byOwner.body.data.pendingDocuments).toEqual([]);
    expect(staffStatus.body.data.pendingDocuments).toEqual([]);
    expect(
      await prisma.policyAcceptance.findFirstOrThrow({ where: { brandId: owner.brandId } }),
    ).toMatchObject({ userId: owner.userId, ...signatory });
  });

  it("cannot be accepted by a shopper", async () => {
    const agreement = await publishPolicyVersion(PolicyDocumentType.SELLER_AGREEMENT);
    const shopper = await createSignedInUser();

    const response = await accept(shopper.authHeader, { versionIds: [agreement.id] });

    expect(response.status).toBe(400);
  });
});

describe("the agreement gate", () => {
  it("lets requests through while nothing is published", async () => {
    const { authHeader } = await createSignedInUser();

    const response = await request(testApp)
      .post("/api/orders/checkout")
      .set("Authorization", authHeader)
      .send({});

    expect(response.status).toBe(422);
  });

  it("blocks checkout until accepted and leaves reading untouched", async () => {
    const versionIds = await publishUserAgreements();
    const { authHeader } = await createSignedInUser();
    const checkout = () =>
      request(testApp).post("/api/orders/checkout").set("Authorization", authHeader).send({});

    const blocked = await checkout();
    const reading = await request(testApp).get("/api/orders").set("Authorization", authHeader);
    await accept(authHeader, { versionIds });
    const allowed = await checkout();

    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe("AGREEMENT_REQUIRED");
    expect(blocked.body.details.pendingDocuments).toHaveLength(2);
    expect(reading.status).toBe(200);
    expect(allowed.status).toBe(422);
  });

  it("blocks a muse application until creator terms are accepted", async () => {
    const terms = await publishPolicyVersion(PolicyDocumentType.CREATOR_TERMS);
    const { authHeader } = await createSignedInUser();
    const apply = () =>
      request(testApp).post("/api/creators/apply").set("Authorization", authHeader);

    const blockedApplication = await apply();
    await accept(authHeader, { versionIds: [terms.id] });
    const application = await apply();

    expect(blockedApplication.body.code).toBe("AGREEMENT_REQUIRED");
    expect(application.status).toBe(200);
  });

  it("keeps the community guidelines out of the general status until they are asked for", async () => {
    const guidelines = await publishPolicyVersion(PolicyDocumentType.COMMUNITY_GUIDELINES);
    const { authHeader } = await createSignedInUser();

    const generalStatus = await readStatus(authHeader);
    const communityStatus = await readStatus(authHeader).query({ audience: "COMMUNITY" });
    await accept(authHeader, { versionIds: [guidelines.id] });
    const acceptedStatus = await readStatus(authHeader).query({ audience: "COMMUNITY" });

    expect(generalStatus.body.data.pendingDocuments).toEqual([]);
    expect(pendingTypes(communityStatus.body.data.pendingDocuments)).toEqual([
      PolicyDocumentType.COMMUNITY_GUIDELINES,
    ]);
    expect(acceptedStatus.body.data.pendingDocuments).toEqual([]);
  });

  it("rejects an unknown audience filter", async () => {
    const { authHeader } = await createSignedInUser();

    const response = await readStatus(authHeader).query({ audience: "EVERYONE" });

    expect(response.status).toBe(422);
  });

  it("blocks brand product changes until the brand has accepted the seller agreement", async () => {
    const agreement = await publishPolicyVersion(PolicyDocumentType.SELLER_AGREEMENT);
    const owner = await createSignedInBrandMember();
    const productId = randomUUID();
    const productWrites = [
      () => request(testApp).post("/api/products"),
      () => request(testApp).patch(`/api/products/${productId}`),
      () => request(testApp).patch(`/api/products/${productId}/stock`),
      () => request(testApp).post(`/api/products/${productId}/discount`),
      () => request(testApp).patch(`/api/products/${productId}/discount`),
    ];

    for (const productWrite of productWrites) {
      const blocked = await productWrite().set("Authorization", owner.authHeader).send({});
      expect(blocked.body.code).toBe("AGREEMENT_REQUIRED");
    }

    await accept(owner.authHeader, {
      versionIds: [agreement.id],
      signatoryName: "Asha Rai",
      signatoryRole: "Director",
    });
    const allowed = await request(testApp)
      .post("/api/products")
      .set("Authorization", owner.authHeader)
      .send({});

    expect(allowed.status).toBe(422);
  });
});

describe("stored records", () => {
  it("cannot change or delete a published version or an acceptance", async () => {
    const version = await publishPolicyVersion(PolicyDocumentType.TERMS_OF_SERVICE);
    const { authHeader } = await createSignedInUser();
    await accept(authHeader, { versionIds: [version.id] });

    await expect(
      prisma.policyVersion.update({ where: { id: version.id }, data: { title: "Changed" } }),
    ).rejects.toThrow();
    await expect(prisma.policyVersion.delete({ where: { id: version.id } })).rejects.toThrow();
    await expect(
      prisma.policyAcceptance.updateMany({ data: { ipAddress: "changed" } }),
    ).rejects.toThrow();
    await expect(prisma.policyAcceptance.deleteMany()).rejects.toThrow();
  });

  it("allows only one draft per document type", async () => {
    const draft = {
      documentType: PolicyDocumentType.TERMS_OF_SERVICE,
      title: "Draft",
      body: "Body",
      createdById: randomUUID(),
    };
    await prisma.policyVersion.create({ data: { ...draft, versionNumber: 1 } });

    await expect(
      prisma.policyVersion.create({ data: { ...draft, versionNumber: 2 } }),
    ).rejects.toThrow();
  });
});

describe("platform document management", () => {
  const draftBody = { title: "Terms", body: "## Terms\n\nText.", requiresReacceptance: false };

  const createDraft = (authHeader: string) =>
    request(testApp)
      .post("/api/platform/policies/TERMS_OF_SERVICE/versions")
      .set("Authorization", authHeader)
      .send(draftBody);

  it("drafts, edits and publishes a version, auditing each step", async () => {
    const { authHeader } = await createAdminSession();

    const created = await createDraft(authHeader);
    const duplicate = await createDraft(authHeader);
    const draftUrl = `/api/platform/policies/versions/${created.body.data.id}`;
    const hiddenFromPublic = await request(testApp).get("/api/policies/TERMS_OF_SERVICE");
    const edited = await request(testApp)
      .patch(draftUrl)
      .set("Authorization", authHeader)
      .send({ title: "Terms of service" });
    const published = await request(testApp)
      .post(`${draftUrl}/publish`)
      .set("Authorization", authHeader)
      .send({});
    const editAfterPublish = await request(testApp)
      .patch(draftUrl)
      .set("Authorization", authHeader)
      .send({ title: "Too late" });
    const deleteAfterPublish = await request(testApp)
      .delete(draftUrl)
      .set("Authorization", authHeader);
    const nextDraft = await createDraft(authHeader);
    const versions = await request(testApp)
      .get("/api/platform/policies/TERMS_OF_SERVICE/versions")
      .set("Authorization", authHeader);

    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      versionNumber: 1,
      status: PolicyVersionStatus.DRAFT,
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe("DRAFT_ALREADY_EXISTS");
    expect(hiddenFromPublic.status).toBe(404);
    expect(edited.body.data.title).toBe("Terms of service");
    expect(published.body.data).toMatchObject({ status: PolicyVersionStatus.PUBLISHED });
    expect(editAfterPublish.body.code).toBe("POLICY_VERSION_NOT_DRAFT");
    expect(deleteAfterPublish.status).toBe(409);
    expect(nextDraft.body.data.versionNumber).toBe(2);
    expect(versions.body.data.versions).toMatchObject([{ versionNumber: 2 }, { versionNumber: 1 }]);

    const auditEntries = await prisma.platformAuditLog.findMany({
      where: { targetId: created.body.data.id },
    });
    expect(auditEntries.map(({ action }) => action).sort()).toEqual(
      [
        PLATFORM_AUDIT_ACTION.POLICY_DRAFT_CREATED,
        PLATFORM_AUDIT_ACTION.POLICY_DRAFT_UPDATED,
        PLATFORM_AUDIT_ACTION.POLICY_VERSION_PUBLISHED,
      ].sort(),
    );
  });

  it("publishes for a future date but not a past one, and deletes drafts", async () => {
    const { authHeader } = await createAdminSession();
    const created = await createDraft(authHeader);
    const publishUrl = `/api/platform/policies/versions/${created.body.data.id}/publish`;
    const effectiveAt = addDays(new Date(), 30).toISOString();

    const inThePast = await request(testApp)
      .post(publishUrl)
      .set("Authorization", authHeader)
      .send({ effectiveAt: subDays(new Date(), 1).toISOString() });
    const scheduled = await request(testApp)
      .post(publishUrl)
      .set("Authorization", authHeader)
      .send({ effectiveAt });
    const secondDraft = await createDraft(authHeader);
    const deleted = await request(testApp)
      .delete(`/api/platform/policies/versions/${secondDraft.body.data.id}`)
      .set("Authorization", authHeader);
    const missing = await request(testApp)
      .get(`/api/platform/policies/versions/${secondDraft.body.data.id}`)
      .set("Authorization", authHeader);

    expect(inThePast.body.code).toBe("EFFECTIVE_AT_IN_PAST");
    expect(scheduled.body.data.effectiveAt).toBe(effectiveAt);
    expect(deleted.status).toBe(200);
    expect(missing.status).toBe(404);
  });

  it("lists acceptance records with filters and counts accepted against pending", async () => {
    const versionIds = await publishUserAgreements();
    const sellerAgreement = await publishPolicyVersion(PolicyDocumentType.SELLER_AGREEMENT);
    const accepting = await createSignedInUser();
    await createSignedInUser();
    const owner = await createSignedInBrandMember();
    await accept(accepting.authHeader, { versionIds });
    await accept(owner.authHeader, {
      versionIds: [sellerAgreement.id],
      signatoryName: "Asha Rai",
      signatoryRole: "Director",
    });
    const { authHeader } = await createAdminSession();
    const listRecords = (query: Record<string, string | number>) =>
      request(testApp)
        .get("/api/platform/policies/acceptances")
        .query(query)
        .set("Authorization", authHeader);

    const byEmail = await listRecords({ userEmail: accepting.email.toUpperCase() });
    const byType = await listRecords({ documentType: PolicyDocumentType.SELLER_AGREEMENT });
    const byBrand = await listRecords({ brandId: owner.brandId });
    const byVersion = await listRecords({ versionId: sellerAgreement.id });
    const firstPage = await listRecords({ limit: 2 });
    const secondPage = await listRecords({ limit: 2, cursor: firstPage.body.data.nextCursor });
    const counts = await request(testApp)
      .get("/api/platform/policies/acceptance-counts")
      .set("Authorization", authHeader);

    expect(byEmail.body.data.acceptances).toHaveLength(2);
    expect(byType.body.data.acceptances).toMatchObject([{ brandId: owner.brandId }]);
    expect(byBrand.body.data.acceptances).toHaveLength(1);
    expect(byVersion.body.data.acceptances).toHaveLength(1);
    expect(firstPage.body.data.acceptances).toHaveLength(2);
    expect(secondPage.body.data.acceptances).toHaveLength(1);

    const countsByType = Object.fromEntries(
      counts.body.data.counts.map((count: { documentType: string }) => [count.documentType, count]),
    );
    expect(countsByType[PolicyDocumentType.SELLER_AGREEMENT]).toMatchObject({
      acceptedCount: 1,
      pendingCount: 0,
    });
    const { acceptedCount, pendingCount } = countsByType[PolicyDocumentType.TERMS_OF_SERVICE];
    expect(acceptedCount).toBe(1);
    expect(acceptedCount + pendingCount).toBe(
      await prisma.user.count({
        where: { role: { in: [UserRole.CUSTOMER, UserRole.BRAND_OWNER] } },
      }),
    );
  });

  it("is closed to shoppers", async () => {
    const { authHeader } = await createSignedInUser();

    const response = await createDraft(authHeader);

    expect(response.status).toBe(403);
  });
});
