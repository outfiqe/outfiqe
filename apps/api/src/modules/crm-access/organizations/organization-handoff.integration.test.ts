import { randomUUID } from "node:crypto";

import { OWNER_HANDOFF_STATUS } from "@outfiqe/utils";
import { addDays } from "date-fns/addDays";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "#db/prisma.js";
import { MembershipStatus } from "#generated/prisma/enums.js";
import {
  addMembership,
  authHeaderFor,
  createBrand,
  createBrandOwner,
  createPlatformStaffUser,
  createStaffUser,
  makeSuperAdmin,
  seedOrganization,
} from "#test/integration/crm-access-fixtures.js";
import { grantLimitedPlatformStaffMembership } from "#test/integration/crm-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

import { BUILT_IN_ROLE_NAME } from "../crm-access.constants.js";

const { sendEmailMock } = vi.hoisted(() => ({ sendEmailMock: vi.fn() }));

vi.mock("#lib/email.utils.js", () => ({ sendEmail: sendEmailMock }));

beforeEach(() => {
  sendEmailMock.mockReset();
  sendEmailMock.mockResolvedValue(true);
});

const seedStaffHeadedBrandWorkspace = async ({ withBrandOwner = true } = {}) => {
  const { organization, adminRole, memberRole } = await seedOrganization();
  const brand = await createBrand("Handoff Brand");
  const brandOwner = withBrandOwner ? await createBrandOwner(brand.id) : null;
  const headStaff = await createStaffUser("Workspace Head Staff");
  const headMembership = await addMembership(organization.id, headStaff.id, adminRole.id);
  await makeSuperAdmin(organization.id, headMembership.id);
  const linkedOrganization = await prisma.organization.update({
    where: { id: organization.id },
    data: { linkedBrandId: brand.id },
  });
  return { organization: linkedOrganization, adminRole, memberRole, brandOwner, headMembership };
};

const createTransferRequest = (
  organizationId: string,
  fromMembershipId: string,
  toMembershipId: string,
  overrides: { expiresAt?: Date; declinedAt?: Date; revokedAt?: Date } = {},
) =>
  prisma.ownershipTransferRequest.create({
    data: {
      organizationId,
      fromMembershipId,
      toMembershipId,
      removeSenderMembershipOnAccept: true,
      expiresAt: overrides.expiresAt ?? addDays(new Date(), 3),
      declinedAt: overrides.declinedAt,
      revokedAt: overrides.revokedAt,
    },
  });

const listOwnerHandoffs = async (viewerUserId: string) => {
  const response = await request(testApp)
    .get("/api/crm/organizations")
    .set("Authorization", authHeaderFor(viewerUserId));
  expect(response.status).toBe(200);
  return new Map<string, { ownerHandoff: unknown }>(
    response.body.data.organizations.map((organization: { id: string; ownerHandoff: unknown }) => [
      organization.id,
      organization,
    ]),
  );
};

describe("GET /api/crm/organizations ownerHandoff", () => {
  it("reports no owner invited for a staff-headed brand workspace with no request", async () => {
    const { organization } = await seedStaffHeadedBrandWorkspace();
    const viewer = await createPlatformStaffUser("Handoff Viewer");

    const listed = await listOwnerHandoffs(viewer.id);

    expect(listed.get(organization.id)?.ownerHandoff).toEqual({
      status: OWNER_HANDOFF_STATUS.NO_OWNER_INVITED,
      expiresAt: null,
      ownerName: null,
    });
  });

  it("reports awaiting owner with the expiry and recipient name for a live request", async () => {
    const { organization, adminRole, brandOwner, headMembership } =
      await seedStaffHeadedBrandWorkspace();
    const ownerMembership = await addMembership(organization.id, brandOwner!.id, adminRole.id);
    const request = await createTransferRequest(
      organization.id,
      headMembership.id,
      ownerMembership.id,
    );
    const viewer = await createPlatformStaffUser("Handoff Viewer");

    const listed = await listOwnerHandoffs(viewer.id);

    expect(listed.get(organization.id)?.ownerHandoff).toEqual({
      status: OWNER_HANDOFF_STATUS.AWAITING_OWNER,
      expiresAt: request.expiresAt.toISOString(),
      ownerName: brandOwner!.name,
    });
  });

  it.each([
    ["expired", { expiresAt: addDays(new Date(), -1) }],
    ["declined", { declinedAt: new Date() }],
    ["revoked", { revokedAt: new Date() }],
  ])("reports hand-off expired when the only request was %s", async (_label, overrides) => {
    const { organization, adminRole, brandOwner, headMembership } =
      await seedStaffHeadedBrandWorkspace();
    const ownerMembership = await addMembership(organization.id, brandOwner!.id, adminRole.id);
    await createTransferRequest(organization.id, headMembership.id, ownerMembership.id, overrides);
    const viewer = await createPlatformStaffUser("Handoff Viewer");

    const listed = await listOwnerHandoffs(viewer.id);

    expect(listed.get(organization.id)?.ownerHandoff).toMatchObject({
      status: OWNER_HANDOFF_STATUS.HANDOFF_EXPIRED,
      expiresAt: null,
    });
  });

  it("reports null for an owner-headed brand workspace and an unlinked workspace", async () => {
    const {
      organization: ownerHeaded,
      adminRole,
      brandOwner,
    } = await seedStaffHeadedBrandWorkspace();
    const ownerMembership = await addMembership(ownerHeaded.id, brandOwner!.id, adminRole.id);
    await makeSuperAdmin(ownerHeaded.id, ownerMembership.id);
    const { organization: unlinked, adminRole: unlinkedAdminRole } = await seedOrganization();
    const unlinkedHead = await createStaffUser("Unlinked Head");
    const unlinkedHeadMembership = await addMembership(
      unlinked.id,
      unlinkedHead.id,
      unlinkedAdminRole.id,
    );
    await makeSuperAdmin(unlinked.id, unlinkedHeadMembership.id);
    const viewer = await createPlatformStaffUser("Handoff Viewer");

    const listed = await listOwnerHandoffs(viewer.id);

    expect(listed.get(ownerHeaded.id)?.ownerHandoff).toBeNull();
    expect(listed.get(unlinked.id)?.ownerHandoff).toBeNull();
  });
});

describe("POST /api/crm/organizations/:organizationId/owner-handoff", () => {
  const sendHandoff = (organizationId: string, actorUserId: string) =>
    request(testApp)
      .post(`/api/crm/organizations/${organizationId}/owner-handoff`)
      .set("Authorization", authHeaderFor(actorUserId));

  it("invites the brand owner as Admin, asks them to take over and emails them", async () => {
    const { organization, headMembership, brandOwner } = await seedStaffHeadedBrandWorkspace();
    const actor = await createPlatformStaffUser("Handoff Sender");

    const response = await sendHandoff(organization.id, actor.id);

    expect(response.status).toBe(200);
    expect(response.body.data.ownerHandoff).toMatchObject({
      status: OWNER_HANDOFF_STATUS.AWAITING_OWNER,
      ownerName: brandOwner!.name,
    });

    const ownerMembership = await prisma.membership.findUniqueOrThrow({
      where: { userId_organizationId: { userId: brandOwner!.id, organizationId: organization.id } },
      include: { role: true },
    });
    expect(ownerMembership.status).toBe(MembershipStatus.ACTIVE);
    expect(ownerMembership.role.name).toBe(BUILT_IN_ROLE_NAME.ADMIN);

    const transfer = await prisma.ownershipTransferRequest.findFirstOrThrow({
      where: { organizationId: organization.id },
    });
    expect(transfer).toMatchObject({
      fromMembershipId: headMembership.id,
      toMembershipId: ownerMembership.id,
      removeSenderMembershipOnAccept: true,
    });
    expect(sendEmailMock).toHaveBeenCalledTimes(1);

    const auditEntry = await prisma.platformAuditLog.findFirstOrThrow({
      where: { organizationId: organization.id, action: "workspace-owner-handoff.sent" },
    });
    expect(auditEntry.actorUserId).toBe(actor.id);
  });

  it("reactivates a deactivated owner membership with the Admin role", async () => {
    const { organization, memberRole, brandOwner } = await seedStaffHeadedBrandWorkspace();
    const deactivatedMembership = await addMembership(
      organization.id,
      brandOwner!.id,
      memberRole.id,
      MembershipStatus.DEACTIVATED,
    );
    const actor = await createPlatformStaffUser("Handoff Sender");

    const response = await sendHandoff(organization.id, actor.id);

    expect(response.status).toBe(200);
    const ownerMembership = await prisma.membership.findUniqueOrThrow({
      where: { id: deactivatedMembership.id },
      include: { role: true },
    });
    expect(ownerMembership.status).toBe(MembershipStatus.ACTIVE);
    expect(ownerMembership.role.name).toBe(BUILT_IN_ROLE_NAME.ADMIN);
  });

  it("revokes an older live request and leaves exactly one live request", async () => {
    const { organization, adminRole, brandOwner, headMembership } =
      await seedStaffHeadedBrandWorkspace();
    const ownerMembership = await addMembership(organization.id, brandOwner!.id, adminRole.id);
    const olderRequest = await createTransferRequest(
      organization.id,
      headMembership.id,
      ownerMembership.id,
    );
    const actor = await createPlatformStaffUser("Handoff Sender");

    const response = await sendHandoff(organization.id, actor.id);

    expect(response.status).toBe(200);
    const revokedOlderRequest = await prisma.ownershipTransferRequest.findUniqueOrThrow({
      where: { id: olderRequest.id },
    });
    expect(revokedOlderRequest.revokedAt).not.toBeNull();
    const liveRequestCount = await prisma.ownershipTransferRequest.count({
      where: { organizationId: organization.id, revokedAt: null, acceptedAt: null },
    });
    expect(liveRequestCount).toBe(1);
  });

  it("lets the brand owner accept the new request and removes the staff head", async () => {
    const { organization, headMembership, brandOwner } = await seedStaffHeadedBrandWorkspace();
    const actor = await createPlatformStaffUser("Handoff Sender");
    await sendHandoff(organization.id, actor.id);
    const transfer = await prisma.ownershipTransferRequest.findFirstOrThrow({
      where: { organizationId: organization.id },
    });

    const acceptResponse = await request(testApp)
      .post(`/api/crm/ownership-transfer/${transfer.id}/accept`)
      .set("Host", `${organization.subdomain}.localhost`)
      .set("Authorization", authHeaderFor(brandOwner!.id));

    expect(acceptResponse.status).toBe(200);
    const acceptedOrganization = await prisma.organization.findUniqueOrThrow({
      where: { id: organization.id },
    });
    expect(acceptedOrganization.superAdminMembershipId).toBe(transfer.toMembershipId);
    expect(await prisma.membership.findUnique({ where: { id: headMembership.id } })).toBeNull();
  });

  it("refuses a workspace that is already owner-headed", async () => {
    const { organization, adminRole, brandOwner } = await seedStaffHeadedBrandWorkspace();
    const ownerMembership = await addMembership(organization.id, brandOwner!.id, adminRole.id);
    await makeSuperAdmin(organization.id, ownerMembership.id);
    const actor = await createPlatformStaffUser("Handoff Sender");

    const response = await sendHandoff(organization.id, actor.id);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("OWNER_HANDOFF_NOT_NEEDED");
  });

  it("refuses a workspace that is not linked to a brand", async () => {
    const { organization, adminRole } = await seedOrganization();
    const head = await createStaffUser("Unlinked Head");
    const headMembership = await addMembership(organization.id, head.id, adminRole.id);
    await makeSuperAdmin(organization.id, headMembership.id);
    const actor = await createPlatformStaffUser("Handoff Sender");

    const response = await sendHandoff(organization.id, actor.id);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("OWNER_HANDOFF_NOT_NEEDED");
  });

  it("refuses when the brand has no owner account and sends nothing", async () => {
    const { organization } = await seedStaffHeadedBrandWorkspace({ withBrandOwner: false });
    const actor = await createPlatformStaffUser("Handoff Sender");

    const response = await sendHandoff(organization.id, actor.id);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("BRAND_HAS_NO_OWNER");
    expect(
      await prisma.ownershipTransferRequest.count({ where: { organizationId: organization.id } }),
    ).toBe(0);
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it("answers not found for an unknown workspace and rejects a malformed id", async () => {
    const actor = await createPlatformStaffUser("Handoff Sender");

    const unknownResponse = await sendHandoff(randomUUID(), actor.id);
    const malformedResponse = await sendHandoff("not-a-uuid", actor.id);

    expect(unknownResponse.status).toBe(404);
    expect(malformedResponse.status).toBe(422);
  });

  it("blocks a platform staffer without platform:organizations:manage", async () => {
    const { organization } = await seedStaffHeadedBrandWorkspace();
    const limitedStaff = await createStaffUser("Limited Handoff Staff");
    await grantLimitedPlatformStaffMembership(limitedStaff.id);

    const response = await sendHandoff(organization.id, limitedStaff.id);

    expect(response.status).toBe(403);
    expect(
      await prisma.ownershipTransferRequest.count({ where: { organizationId: organization.id } }),
    ).toBe(0);
  });
});
