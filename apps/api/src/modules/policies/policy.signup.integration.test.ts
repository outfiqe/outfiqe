import { randomUUID } from "node:crypto";

import { addHours } from "date-fns/addHours";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import {
  MakesOwnPieces,
  PolicyAcceptanceSource,
  PolicyDocumentType,
  UserRole,
} from "#generated/prisma/enums.js";
import { generateOpaqueToken, hashToken } from "#lib/opaque-token.utils.js";
import { policyAcceptanceService } from "#modules/policies/acceptance.service.js";
import { POLICY_AUDIENCE } from "#modules/policies/policy.constants.js";
import {
  createAdminInvite,
  createCrmInvite,
  DEFAULT_TEST_PASSWORD,
  registerBody,
} from "#test/integration/auth-fixtures.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import { publishPolicyVersion, publishUserAgreements } from "#test/integration/policy-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import { uniquePhone } from "#test/integration/unique-values.js";

const credentials = () => ({
  phone: uniquePhone(),
  password: DEFAULT_TEST_PASSWORD,
  confirmPassword: DEFAULT_TEST_PASSWORD,
});

const createBrandInviteToken = async (): Promise<string> => {
  const { userId } = await createAdminSession();
  const rawToken = generateOpaqueToken();
  const email = `brand-invite-${randomUUID()}@outfiqe.test`;
  const brand = await prisma.brand.create({
    data: {
      name: "Invited Brand",
      contactName: "Brand Contact",
      email,
      phone: uniquePhone(),
      instagram: "@invited.brand",
    },
  });
  await prisma.brandInvite.create({
    data: {
      brandId: brand.id,
      email,
      tokenHash: hashToken(rawToken),
      expiresAt: addHours(new Date(), 1),
      approvedById: userId,
    },
  });
  return rawToken;
};

const findAcceptancesByEmail = (email: string) =>
  prisma.policyAcceptance.findMany({ where: { user: { email } } });

describe("registration with published agreements", () => {
  it("refuses to create an account without all of them", async () => {
    const [termsVersionId] = await publishUserAgreements();
    const body = registerBody();

    const response = await request(testApp)
      .post("/api/auth/register")
      .send({ ...body, acceptedPolicyVersionIds: [termsVersionId] });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("AGREEMENT_REQUIRED");
    expect(response.body.details.pendingDocuments).toHaveLength(1);
    expect(await prisma.user.count({ where: { email: body.email } })).toBe(0);
  });

  it("creates the account and records the acceptances together", async () => {
    const acceptedPolicyVersionIds = await publishUserAgreements();
    const body = registerBody();

    const response = await request(testApp)
      .post("/api/auth/register")
      .send({ ...body, acceptedPolicyVersionIds });

    expect(response.status).toBe(201);
    const acceptances = await findAcceptancesByEmail(body.email);
    expect(acceptances).toHaveLength(2);
    expect(acceptances[0]).toMatchObject({ source: PolicyAcceptanceSource.REGISTRATION });
  });

  it("records nothing while nothing is published", async () => {
    const body = registerBody();

    const response = await request(testApp)
      .post("/api/auth/register")
      .send({ ...body, acceptedPolicyVersionIds: [randomUUID()] });

    expect(response.status).toBe(201);
    expect(await findAcceptancesByEmail(body.email)).toEqual([]);
  });

  it("applies to brand, staff and CRM invites", async () => {
    const acceptedPolicyVersionIds = await publishUserAgreements();
    const brandInviteToken = await createBrandInviteToken();
    const adminInviteToken = await createAdminInvite();
    const { rawToken: crmInviteToken } = await createCrmInvite();
    const invites = [
      { url: "/api/auth/register/brand", body: { inviteToken: brandInviteToken, name: "Owner" } },
      { url: "/api/auth/register/admin", body: { inviteToken: adminInviteToken } },
      {
        url: "/api/auth/register/crm-invite",
        body: { inviteToken: crmInviteToken, name: "Staff" },
      },
    ];

    for (const { url, body } of invites) {
      const inviteBody = { ...body, ...credentials() };
      const refused = await request(testApp).post(url).send(inviteBody);
      const created = await request(testApp)
        .post(url)
        .send({ ...inviteBody, acceptedPolicyVersionIds });

      expect(refused.body.code, url).toBe("AGREEMENT_REQUIRED");
      expect(created.status, url).toBe(201);
    }

    expect(
      await prisma.policyAcceptance.count({ where: { source: PolicyAcceptanceSource.INVITE } }),
    ).toBe(invites.length * acceptedPolicyVersionIds.length);
  });
});

describe("registration with published community guidelines", () => {
  const publishShopperAgreements = async (): Promise<string[]> => {
    const userVersionIds = await publishUserAgreements();
    const guidelines = await publishPolicyVersion(PolicyDocumentType.COMMUNITY_GUIDELINES);
    return [...userVersionIds, guidelines.id];
  };

  it("refuses to create an account without the guidelines", async () => {
    const [termsVersionId, privacyVersionId] = await publishShopperAgreements();
    const body = registerBody();

    const response = await request(testApp)
      .post("/api/auth/register")
      .send({ ...body, acceptedPolicyVersionIds: [termsVersionId, privacyVersionId] });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("AGREEMENT_REQUIRED");
    expect(
      response.body.details.pendingDocuments.map(
        ({ documentType }: { documentType: string }) => documentType,
      ),
    ).toEqual([PolicyDocumentType.COMMUNITY_GUIDELINES]);
    expect(await prisma.user.count({ where: { email: body.email } })).toBe(0);
  });

  it("records the terms, privacy policy and guidelines together and never asks for the guidelines again", async () => {
    const acceptedPolicyVersionIds = await publishShopperAgreements();
    const body = registerBody();

    const response = await request(testApp)
      .post("/api/auth/register")
      .send({ ...body, acceptedPolicyVersionIds });

    expect(response.status).toBe(201);
    const acceptances = await findAcceptancesByEmail(body.email);
    expect(acceptances.map(({ policyVersionId }) => policyVersionId).sort()).toEqual(
      [...acceptedPolicyVersionIds].sort(),
    );
    expect(acceptances.every(({ source }) => source === PolicyAcceptanceSource.REGISTRATION)).toBe(
      true,
    );

    const { id: userId } = await prisma.user.findUniqueOrThrow({ where: { email: body.email } });
    const communityStatus = await policyAcceptanceService.getStatus(
      { userId, role: UserRole.CUSTOMER },
      POLICY_AUDIENCE.COMMUNITY,
    );
    expect(communityStatus.pendingDocuments).toEqual([]);
  });

  it("does not ask staff, brand or CRM invites for the guidelines", async () => {
    const acceptedPolicyVersionIds = await publishUserAgreements();
    await publishPolicyVersion(PolicyDocumentType.COMMUNITY_GUIDELINES);
    const adminInviteToken = await createAdminInvite();

    const created = await request(testApp)
      .post("/api/auth/register/admin")
      .send({ inviteToken: adminInviteToken, ...credentials(), acceptedPolicyVersionIds });

    expect(created.status).toBe(201);
  });
});

describe("brand applications with published agreements", () => {
  const applicationBody = () => ({
    brandName: "Test Atelier",
    contactName: "Jordan Lee",
    email: `brand-${randomUUID()}@outfiqe.test`,
    phone: uniquePhone(),
    instagram: "@test.atelier",
    makesOwnPieces: MakesOwnPieces.MAKES,
  });

  it("requires acceptance and stores it on the application", async () => {
    const acceptedPolicyVersionIds = await publishUserAgreements();
    const body = applicationBody();

    const refused = await request(testApp).post("/api/brand-applications").send(body);
    const received = await request(testApp)
      .post("/api/brand-applications")
      .send({ ...body, acceptedPolicyVersionIds });

    expect(refused.status).toBe(400);
    expect(refused.body.code).toBe("AGREEMENT_REQUIRED");
    expect(received.status).toBe(201);
    const stored = await prisma.brandApplication.findFirstOrThrow({ where: { email: body.email } });
    expect(stored.acceptedPolicyVersionIds.sort()).toEqual([...acceptedPolicyVersionIds].sort());
    expect(stored.acceptedPoliciesAt).not.toBeNull();
  });

  it("leaves the acceptance fields empty while nothing is published", async () => {
    const body = applicationBody();

    await request(testApp).post("/api/brand-applications").send(body);

    expect(
      await prisma.brandApplication.findFirstOrThrow({ where: { email: body.email } }),
    ).toMatchObject({ acceptedPolicyVersionIds: [], acceptedPoliciesAt: null });
  });
});
