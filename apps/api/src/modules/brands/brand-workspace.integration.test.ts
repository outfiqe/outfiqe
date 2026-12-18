import { randomUUID } from "node:crypto";

import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import {
  AccountStatus,
  BrandActivityAction,
  BrandRole,
  MembershipStatus,
  UserRole,
} from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import {
  BUILT_IN_ROLE_NAME,
  PERMISSION_CATALOG,
} from "#modules/crm-access/crm-access.constants.js";
import { crmAccessService } from "#modules/crm-access/crm-access.service.js";
import { crmInviteService } from "#modules/crm-access/invites/invite.service.js";
import {
  createBrand,
  createBrandOwner,
  seedOrganization,
} from "#test/integration/crm-access-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import { uniquePhone } from "#test/integration/unique-values.js";

const WORKSPACE_PATH = "/api/brands/me/workspace";
const OWNER_GRANT = { isSuperAdmin: true, permissionKeys: [] };

beforeEach(async () => {
  await prisma.permission.createMany({ data: PERMISSION_CATALOG, skipDuplicates: true });
});

const brandOwnerAuthHeader = (userId: string) =>
  `Bearer ${generateTokenpair({ sub: userId, role: UserRole.BRAND_OWNER }).accessToken}`;

const createBrandStaff = async (brandId: string) => {
  const staff = await prisma.user.create({
    data: {
      email: `brand-staff-${randomUUID()}@outfiqe.test`,
      name: "Brand Staff",
      handle: `brand-staff-${randomUUID().slice(0, 8)}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      role: UserRole.BRAND_OWNER,
    },
  });
  await prisma.brandMembership.create({
    data: { userId: staff.id, brandId, role: BrandRole.STAFF },
  });
  return staff;
};

const setUpWorkspace = async (brandName = `Atelier ${randomUUID().slice(0, 8)}`) => {
  const brand = await createBrand(brandName);
  const owner = await createBrandOwner(brand.id);
  const response = await request(testApp)
    .post(WORKSPACE_PATH)
    .set("Authorization", brandOwnerAuthHeader(owner.id));
  return { brand, owner, response };
};

const inviteStaffByEmail = async (workspaceId: string, ownerUserId: string) => {
  const organization = await prisma.organization.findUniqueOrThrow({
    where: { id: workspaceId },
  });
  const memberRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: workspaceId, name: BUILT_IN_ROLE_NAME.MEMBER },
  });
  return crmInviteService.inviteMember(
    organization,
    `invitee-${randomUUID()}@outfiqe.test`,
    memberRole.id,
    ownerUserId,
    OWNER_GRANT,
    { userId: ownerUserId, ipAddress: null },
  );
};

describe("POST /api/brands/me/workspace", () => {
  it("creates the brand's workspace with the owner as an Admin member and no trial", async () => {
    const { brand, owner, response } = await setUpWorkspace("Atelier Kathmandu");

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      name: "Atelier Kathmandu",
      seats: { used: 1, limit: 2 },
      advancedFeaturesEnabled: false,
    });

    const organization = await prisma.organization.findUniqueOrThrow({
      where: { id: response.body.data.id },
    });
    expect(organization.linkedBrandId).toBe(brand.id);
    expect(organization.trialEndsAt).toBeNull();
    expect(organization.isPlatformOrg).toBe(false);
    expect(response.body.data.subdomain).toBe(organization.subdomain);

    const membership = await prisma.membership.findUniqueOrThrow({
      where: { userId_organizationId: { userId: owner.id, organizationId: organization.id } },
      include: { role: true },
    });
    expect(membership.role.name).toBe(BUILT_IN_ROLE_NAME.ADMIN);
    expect(membership.status).toBe("ACTIVE");
    expect(organization.superAdminMembershipId).toBe(membership.id);
    expect(await prisma.subscription.count({ where: { organizationId: organization.id } })).toBe(0);
  });

  it("records the creation in the brand activity log", async () => {
    const { brand, owner, response } = await setUpWorkspace();

    const entries = await prisma.brandActivityLog.findMany({
      where: { brandId: brand.id, action: BrandActivityAction.WORKSPACE_CREATED },
    });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      actorUserId: owner.id,
      actorBrandRole: BrandRole.OWNER,
      targetType: "workspace",
      targetId: response.body.data.id,
    });
  });

  it("picks a different subdomain when the brand's name is already taken", async () => {
    const sharedName = `Echo Label ${randomUUID().slice(0, 8)}`;
    const first = await setUpWorkspace(sharedName);
    const second = await setUpWorkspace(sharedName);

    expect(first.response.status).toBe(201);
    expect(second.response.status).toBe(201);
    expect(second.response.body.data.subdomain).not.toBe(first.response.body.data.subdomain);
  });

  it("refuses a second workspace for the same brand and leaves the first untouched", async () => {
    const { brand, owner, response: firstResponse } = await setUpWorkspace();

    const secondResponse = await request(testApp)
      .post(WORKSPACE_PATH)
      .set("Authorization", brandOwnerAuthHeader(owner.id));

    expect(secondResponse.status).toBe(409);
    expect(secondResponse.body.code).toBe("BRAND_WORKSPACE_EXISTS");
    const workspaces = await prisma.organization.findMany({ where: { linkedBrandId: brand.id } });
    expect(workspaces.map(({ id }) => id)).toEqual([firstResponse.body.data.id]);
    expect(
      await prisma.brandActivityLog.count({
        where: { brandId: brand.id, action: BrandActivityAction.WORKSPACE_CREATED },
      }),
    ).toBe(1);
  });

  it("creates one workspace when the owner double-clicks", async () => {
    const brand = await createBrand(`Double Click ${randomUUID().slice(0, 8)}`);
    const owner = await createBrandOwner(brand.id);

    const responses = await Promise.all(
      [1, 2].map(() =>
        request(testApp).post(WORKSPACE_PATH).set("Authorization", brandOwnerAuthHeader(owner.id)),
      ),
    );

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await prisma.organization.count({ where: { linkedBrandId: brand.id } })).toBe(1);
  });

  it("refuses a brand staff member and logs the attempt", async () => {
    const brand = await createBrand("Staffed Atelier");
    await createBrandOwner(brand.id);
    const staff = await createBrandStaff(brand.id);

    const response = await request(testApp)
      .post(WORKSPACE_PATH)
      .set("Authorization", brandOwnerAuthHeader(staff.id));

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("BRAND_PERMISSION_DENIED");
    expect(await prisma.organization.count({ where: { linkedBrandId: brand.id } })).toBe(0);
    expect(
      await prisma.brandActivityLog.count({
        where: { brandId: brand.id, action: BrandActivityAction.PERMISSION_DENIED },
      }),
    ).toBe(1);
  });

  it("refuses a suspended brand", async () => {
    const brand = await createBrand("Suspended Atelier");
    const owner = await createBrandOwner(brand.id);
    await prisma.brand.update({
      where: { id: brand.id },
      data: { accountStatus: AccountStatus.SUSPENDED },
    });

    const response = await request(testApp)
      .post(WORKSPACE_PATH)
      .set("Authorization", brandOwnerAuthHeader(owner.id));

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("BRAND_SUSPENDED");
    expect(await prisma.organization.count({ where: { linkedBrandId: brand.id } })).toBe(0);
  });

  it("rejects a caller who is not signed in as a brand owner", async () => {
    const anonymous = await request(testApp).post(WORKSPACE_PATH);
    expect(anonymous.status).toBe(401);

    const brand = await createBrand("Role Check Atelier");
    const owner = await createBrandOwner(brand.id);
    const asCustomer = await request(testApp)
      .post(WORKSPACE_PATH)
      .set(
        "Authorization",
        `Bearer ${generateTokenpair({ sub: owner.id, role: UserRole.CUSTOMER }).accessToken}`,
      );
    expect(asCustomer.status).toBe(403);
  });
});

describe("GET /api/brands/me/workspace", () => {
  it("returns null before the workspace is set up and the workspace afterwards", async () => {
    const brand = await createBrand("Lookup Atelier");
    const owner = await createBrandOwner(brand.id);

    const before = await request(testApp)
      .get(WORKSPACE_PATH)
      .set("Authorization", brandOwnerAuthHeader(owner.id));
    expect(before.status).toBe(200);
    expect(before.body.data).toBeNull();

    const created = await request(testApp)
      .post(WORKSPACE_PATH)
      .set("Authorization", brandOwnerAuthHeader(owner.id));

    const after = await request(testApp)
      .get(WORKSPACE_PATH)
      .set("Authorization", brandOwnerAuthHeader(owner.id));
    expect(after.status).toBe(200);
    expect(after.body.data).toEqual(created.body.data);
    expect(Object.keys(after.body.data).sort()).toEqual([
      "advancedFeaturesEnabled",
      "id",
      "name",
      "seats",
      "subdomain",
    ]);
  });

  it("refuses a brand staff member", async () => {
    const brand = await createBrand("Staff Lookup Atelier");
    await createBrandOwner(brand.id);
    const staff = await createBrandStaff(brand.id);

    const response = await request(testApp)
      .get(WORKSPACE_PATH)
      .set("Authorization", brandOwnerAuthHeader(staff.id));

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("BRAND_PERMISSION_DENIED");
  });

  it("counts a pending invite as a used seat", async () => {
    const { owner, response: created } = await setUpWorkspace();
    await inviteStaffByEmail(created.body.data.id, owner.id);

    const response = await request(testApp)
      .get(WORKSPACE_PATH)
      .set("Authorization", brandOwnerAuthHeader(owner.id));

    expect(response.body.data.seats).toEqual({ used: 2, limit: 2 });
  });
});

describe("brand workspace seat limit", () => {
  it("lets the owner fill the one free staff seat and refuses a second invite", async () => {
    const { owner, response: created } = await setUpWorkspace();
    const workspaceId: string = created.body.data.id;

    await inviteStaffByEmail(workspaceId, owner.id);

    await expect(inviteStaffByEmail(workspaceId, owner.id)).rejects.toMatchObject({
      code: "SEAT_LIMIT_REACHED",
    });
    expect(await prisma.organizationInvite.count({ where: { organizationId: workspaceId } })).toBe(
      1,
    );
  });

  it("refuses to reactivate a removed member when the free seat is taken", async () => {
    const { owner, response: created } = await setUpWorkspace();
    const workspaceId: string = created.body.data.id;
    const organization = await prisma.organization.findUniqueOrThrow({
      where: { id: workspaceId },
    });
    const ownerMembership = await prisma.membership.findFirstOrThrow({
      where: { organizationId: workspaceId, userId: owner.id },
    });
    const memberRole = await prisma.role.findFirstOrThrow({
      where: { organizationId: workspaceId, name: BUILT_IN_ROLE_NAME.MEMBER },
    });
    const formerStaff = await prisma.user.create({
      data: {
        email: `former-staff-${randomUUID()}@outfiqe.test`,
        name: "Former Staff",
        handle: `former-staff-${randomUUID().slice(0, 8)}`,
        phone: uniquePhone(),
        passwordHash: "not-used-in-tests",
        role: UserRole.CUSTOMER,
      },
    });
    const removedMembership = await prisma.membership.create({
      data: {
        userId: formerStaff.id,
        organizationId: workspaceId,
        roleId: memberRole.id,
        status: MembershipStatus.DEACTIVATED,
      },
    });
    await inviteStaffByEmail(workspaceId, owner.id);

    await expect(
      crmAccessService.updateMembership(
        organization,
        ownerMembership.id,
        removedMembership.id,
        { status: MembershipStatus.ACTIVE },
        OWNER_GRANT,
        { userId: owner.id, ipAddress: null },
      ),
    ).rejects.toMatchObject({ code: "SEAT_LIMIT_REACHED" });
    const { status } = await prisma.membership.findUniqueOrThrow({
      where: { id: removedMembership.id },
    });
    expect(status).toBe(MembershipStatus.DEACTIVATED);
  });

  it("never oversells the free seat under concurrent invites", async () => {
    const { owner, response: created } = await setUpWorkspace();
    const workspaceId: string = created.body.data.id;

    const outcomes = await Promise.allSettled([
      inviteStaffByEmail(workspaceId, owner.id),
      inviteStaffByEmail(workspaceId, owner.id),
    ]);

    expect(outcomes.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(await prisma.organizationInvite.count({ where: { organizationId: workspaceId } })).toBe(
      1,
    );
  });

  it("uses the subscription's seats once the workspace has one", async () => {
    const { owner, response: created } = await setUpWorkspace();
    const workspaceId: string = created.body.data.id;
    await prisma.subscription.create({
      data: {
        organizationId: workspaceId,
        plan: "starter",
        seats: 3,
        status: "ACTIVE",
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    await inviteStaffByEmail(workspaceId, owner.id);
    await inviteStaffByEmail(workspaceId, owner.id);
    await expect(inviteStaffByEmail(workspaceId, owner.id)).rejects.toMatchObject({
      code: "SEAT_LIMIT_REACHED",
    });

    const response = await request(testApp)
      .get(WORKSPACE_PATH)
      .set("Authorization", brandOwnerAuthHeader(owner.id));
    expect(response.body.data).toMatchObject({
      seats: { used: 3, limit: 3 },
      advancedFeaturesEnabled: true,
    });
  });

  it("leaves a platform organization without a subscription unlimited", async () => {
    const { organization, memberRole } = await seedOrganization();
    const inviter = await prisma.user.create({
      data: {
        email: `platform-inviter-${randomUUID()}@outfiqe.test`,
        name: "Platform Inviter",
        handle: `platform-inviter-${randomUUID().slice(0, 8)}`,
        phone: uniquePhone(),
        passwordHash: "not-used-in-tests",
        role: UserRole.ADMIN,
      },
    });

    for (let invitation = 0; invitation < 3; invitation++) {
      await crmInviteService.inviteMember(
        organization,
        `unlimited-${randomUUID()}@outfiqe.test`,
        memberRole.id,
        inviter.id,
        OWNER_GRANT,
      );
    }

    expect(
      await prisma.organizationInvite.count({ where: { organizationId: organization.id } }),
    ).toBe(3);
  });
});
