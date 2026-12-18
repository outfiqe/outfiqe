import { randomUUID } from "node:crypto";

import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "#db/prisma.js";
import { eventBus } from "#events/event-bus.js";
import {
  BrandActivityAction,
  BrandActivityOutcome,
  BrandRole,
  MembershipStatus,
  UserRole,
} from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import { generateOpaqueToken, hashToken } from "#lib/opaque-token.utils.js";
import { OWNER_ONLY_ATTEMPT } from "#modules/brand-activity/brand-activity.constants.js";
import {
  createBrand,
  createBrandOwner,
  createCustomerUser,
} from "#test/integration/crm-access-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import { uniquePhone } from "#test/integration/unique-values.js";

import {
  BRAND_PERMISSION_KEYS,
  BRAND_WORKSPACE_ROLE_NAME,
  BRAND_WORKSPACE_ROLE_PERMISSIONS,
  PERMISSION_CATALOG,
} from "./crm-access.constants.js";

const { sendEmailMock } = vi.hoisted(() => ({ sendEmailMock: vi.fn() }));

vi.mock("#lib/email.utils.js", () => ({ sendEmail: sendEmailMock }));

const WORKSPACE_PATH = "/api/brands/me/workspace";
const STAFF_SEAT_COUNT = 5;
const A_DAY_MS = 24 * 60 * 60 * 1000;
const STAFF_MANAGEMENT_PERMISSION_KEYS = ["members:invite", "members:manage", "roles:manage"];

beforeEach(async () => {
  sendEmailMock.mockReset();
  sendEmailMock.mockResolvedValue(true);
  vi.spyOn(eventBus, "publish").mockResolvedValue(undefined);
  await prisma.permission.createMany({ data: PERMISSION_CATALOG, skipDuplicates: true });
});

const bearerFor = (userId: string, role: UserRole) =>
  `Bearer ${generateTokenpair({ sub: userId, role }).accessToken}`;

const setUpWorkspace = async () => {
  const brand = await createBrand(`Staffed Atelier ${randomUUID().slice(0, 8)}`);
  const owner = await createBrandOwner(brand.id);
  const response = await request(testApp)
    .post(WORKSPACE_PATH)
    .set("Authorization", bearerFor(owner.id, UserRole.BRAND_OWNER));
  const organization = await prisma.organization.findUniqueOrThrow({
    where: { id: response.body.data.id },
  });
  await prisma.subscription.create({
    data: {
      organizationId: organization.id,
      plan: "starter",
      seats: STAFF_SEAT_COUNT,
      status: "ACTIVE",
      currentPeriodEnd: new Date(Date.now() + 30 * A_DAY_MS),
    },
  });
  return { brand, owner, organization, setUpResponse: response };
};

type Workspace = Awaited<ReturnType<typeof setUpWorkspace>>;

const findRoleByName = (organizationId: string, name: string) =>
  prisma.role.findFirstOrThrow({ where: { organizationId, name } });

const asWorkspaceMember = (
  workspace: Workspace,
  method: "get" | "post" | "patch" | "delete",
  path: string,
  userId: string,
  role: UserRole,
) =>
  request(testApp)
    [method](path)
    .set("Host", `${workspace.organization.subdomain}.localhost`)
    .set("Authorization", bearerFor(userId, role));

const asOwner = (workspace: Workspace, method: "get" | "post" | "patch" | "delete", path: string) =>
  asWorkspaceMember(workspace, method, path, workspace.owner.id, UserRole.BRAND_OWNER);

const createPendingInvite = async (workspace: Workspace, email: string, roleName: string) => {
  const rawToken = generateOpaqueToken();
  const role = await findRoleByName(workspace.organization.id, roleName);
  const invite = await prisma.organizationInvite.create({
    data: {
      organizationId: workspace.organization.id,
      email,
      roleId: role.id,
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + A_DAY_MS),
      invitedById: workspace.owner.id,
    },
  });
  return { rawToken, invite, role };
};

const joinAsStaff = async (
  workspace: Workspace,
  roleName: string,
  userRole = UserRole.CUSTOMER,
) => {
  const staff = await createCustomerUser("Joined Staff");
  if (userRole !== UserRole.CUSTOMER) {
    await prisma.user.update({ where: { id: staff.id }, data: { role: userRole } });
  }
  const role = await findRoleByName(workspace.organization.id, roleName);
  const membership = await prisma.membership.create({
    data: {
      userId: staff.id,
      organizationId: workspace.organization.id,
      roleId: role.id,
      status: MembershipStatus.ACTIVE,
    },
  });
  return { staff, membership };
};

const activityEntriesFor = (brandId: string, action: BrandActivityAction) =>
  prisma.brandActivityLog.findMany({ where: { brandId, action } });

describe("ready-made brand workspace roles", () => {
  it("creates them with the permissions each one is defined with when the owner sets up the workspace", async () => {
    const { organization } = await setUpWorkspace();

    const roles = await prisma.role.findMany({
      where: { organizationId: organization.id },
      include: { permissions: true },
    });

    for (const [roleName, permissionKeys] of Object.entries(BRAND_WORKSPACE_ROLE_PERMISSIONS)) {
      const role = roles.find(({ name }) => name === roleName);
      expect(role?.isBuiltIn).toBe(true);
      expect(role?.permissions.map(({ permissionKey }) => permissionKey).sort()).toEqual(
        [...permissionKeys].sort(),
      );
    }
  });

  it("never lets the catalogue editor change prices", async () => {
    const { organization } = await setUpWorkspace();

    const catalogueEditor = await prisma.role.findFirstOrThrow({
      where: { organizationId: organization.id, name: BRAND_WORKSPACE_ROLE_NAME.CATALOGUE_EDITOR },
      include: { permissions: true },
    });

    expect(catalogueEditor.permissions.map(({ permissionKey }) => permissionKey)).not.toContain(
      "prices:manage",
    );
  });

  it("offers the brand permissions when listing a workspace's grantable permissions", async () => {
    const workspace = await setUpWorkspace();

    const response = await asOwner(workspace, "get", "/api/crm/permissions");

    expect(response.status).toBe(200);
    const listedKeys: string[] = response.body.data.map(({ key }: { key: string }) => key);
    for (const brandPermissionKey of BRAND_PERMISSION_KEYS) {
      expect(listedKeys).toContain(brandPermissionKey);
    }
  });
});

describe("inviting a shopper into a brand workspace", () => {
  it("lets the owner invite a shopper account, records it, and lets that shopper accept", async () => {
    const workspace = await setUpWorkspace();
    const shopper = await createCustomerUser("Invited Shopper");
    const memberRole = await findRoleByName(workspace.organization.id, "Member");

    const inviteResponse = await asOwner(workspace, "post", "/api/crm/invites").send({
      email: shopper.email,
      roleId: memberRole.id,
    });

    expect(inviteResponse.status).toBe(201);
    const [invitedEntry] = await activityEntriesFor(
      workspace.brand.id,
      BrandActivityAction.STAFF_INVITED,
    );
    expect(invitedEntry).toMatchObject({
      actorUserId: workspace.owner.id,
      actorBrandRole: BrandRole.OWNER,
      targetType: "staff_invite",
    });

    const rawToken = generateOpaqueToken();
    const storedInvite = await prisma.organizationInvite.findFirstOrThrow({
      where: { organizationId: workspace.organization.id, email: shopper.email },
    });
    await prisma.organizationInvite.update({
      where: { id: storedInvite.id },
      data: { tokenHash: hashToken(rawToken) },
    });

    const acceptResponse = await asWorkspaceMember(
      workspace,
      "post",
      "/api/crm/invites/accept",
      shopper.id,
      UserRole.CUSTOMER,
    ).send({ token: rawToken });

    expect(acceptResponse.status).toBe(201);
    const membership = await prisma.membership.findUniqueOrThrow({
      where: {
        userId_organizationId: { userId: shopper.id, organizationId: workspace.organization.id },
      },
    });
    expect(membership.status).toBe(MembershipStatus.ACTIVE);

    const [joinedEntry] = await activityEntriesFor(
      workspace.brand.id,
      BrandActivityAction.STAFF_JOINED,
    );
    expect(joinedEntry).toMatchObject({
      actorUserId: shopper.id,
      actorBrandRole: BrandRole.STAFF,
      targetType: "staff_member",
      targetId: membership.id,
    });
    expect(await prisma.brandMembership.count({ where: { userId: shopper.id } })).toBe(0);
    const shopperAfter = await prisma.user.findUniqueOrThrow({ where: { id: shopper.id } });
    expect(shopperAfter.role).toBe(UserRole.CUSTOMER);
  });

  it("lets a shopper work for several brands", async () => {
    const firstWorkspace = await setUpWorkspace();
    const secondWorkspace = await setUpWorkspace();
    const shopper = await createCustomerUser("Two Brand Shopper");

    for (const workspace of [firstWorkspace, secondWorkspace]) {
      const memberRole = await findRoleByName(workspace.organization.id, "Member");
      const response = await asOwner(workspace, "post", "/api/crm/invites").send({
        email: shopper.email,
        roleId: memberRole.id,
      });
      expect(response.status).toBe(201);
    }
  });

  it.each([UserRole.ADMIN, UserRole.TENANT_STAFF, UserRole.RIDER])(
    "refuses to invite a %s account",
    async (accountRole) => {
      const workspace = await setUpWorkspace();
      const account = await createCustomerUser("Work Only Account");
      await prisma.user.update({ where: { id: account.id }, data: { role: accountRole } });
      const memberRole = await findRoleByName(workspace.organization.id, "Member");

      const response = await asOwner(workspace, "post", "/api/crm/invites").send({
        email: account.email,
        roleId: memberRole.id,
      });

      expect(response.status).toBe(409);
      expect(response.body.code).toBe("EMAIL_NOT_ELIGIBLE");
      expect(
        await prisma.organizationInvite.count({
          where: { organizationId: workspace.organization.id },
        }),
      ).toBe(0);
    },
  );

  it("refuses to invite another brand's owner", async () => {
    const workspace = await setUpWorkspace();
    const otherBrand = await createBrand("Someone Else's Brand");
    const otherOwner = await createBrandOwner(otherBrand.id);
    const memberRole = await findRoleByName(workspace.organization.id, "Member");

    const response = await asOwner(workspace, "post", "/api/crm/invites").send({
      email: otherOwner.email,
      roleId: memberRole.id,
    });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("EMAIL_NOT_ELIGIBLE");
  });

  it("invites an email with no account yet", async () => {
    const workspace = await setUpWorkspace();
    const memberRole = await findRoleByName(workspace.organization.id, "Member");

    const response = await asOwner(workspace, "post", "/api/crm/invites").send({
      email: `brand-new-${randomUUID()}@outfiqe.test`,
      roleId: memberRole.id,
    });

    expect(response.status).toBe(201);
  });

  it.each([UserRole.ADMIN, UserRole.TENANT_STAFF, UserRole.RIDER])(
    "refuses to let a %s account accept an invite that reached it",
    async (accountRole) => {
      const workspace = await setUpWorkspace();
      const account = await createCustomerUser("Wrong Account");
      await prisma.user.update({ where: { id: account.id }, data: { role: accountRole } });
      const { rawToken } = await createPendingInvite(workspace, account.email, "Member");

      const response = await asWorkspaceMember(
        workspace,
        "post",
        "/api/crm/invites/accept",
        account.id,
        accountRole,
      ).send({ token: rawToken });

      expect(response.status).toBe(403);
      expect(response.body.code).toBe("INVITE_NEEDS_SHOPPER_ACCOUNT");
      expect(await prisma.membership.count({ where: { userId: account.id } })).toBe(0);
    },
  );

  it("refuses to let another brand's owner accept", async () => {
    const workspace = await setUpWorkspace();
    const otherBrand = await createBrand("Another Brand");
    const otherOwner = await createBrandOwner(otherBrand.id);
    const { rawToken } = await createPendingInvite(workspace, otherOwner.email, "Member");

    const response = await asWorkspaceMember(
      workspace,
      "post",
      "/api/crm/invites/accept",
      otherOwner.id,
      UserRole.BRAND_OWNER,
    ).send({ token: rawToken });

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("INVITE_NEEDS_SHOPPER_ACCOUNT");
  });

  it("refuses an invite that was sent to someone else's email", async () => {
    const workspace = await setUpWorkspace();
    const intended = await createCustomerUser("Intended Shopper");
    const intruder = await createCustomerUser("Intruding Shopper");
    const { rawToken } = await createPendingInvite(workspace, intended.email, "Member");

    const response = await asWorkspaceMember(
      workspace,
      "post",
      "/api/crm/invites/accept",
      intruder.id,
      UserRole.CUSTOMER,
    ).send({ token: rawToken });

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("INVITE_EMAIL_MISMATCH");
  });

  it("registers a plain shopper account for an email with no account and puts it on the team", async () => {
    const workspace = await setUpWorkspace();
    const email = `new-staff-${randomUUID()}@outfiqe.test`;
    const { rawToken, role } = await createPendingInvite(workspace, email, "Member");

    const response = await request(testApp).post("/api/auth/register/crm-invite").send({
      inviteToken: rawToken,
      name: "New Staff Member",
      phone: uniquePhone(),
      password: "A-Strong-Passphrase-93!",
      confirmPassword: "A-Strong-Passphrase-93!",
    });

    expect(response.status).toBe(201);
    const createdUser = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(createdUser.role).toBe(UserRole.CUSTOMER);
    expect(createdUser.emailVerified).toBe(true);
    const membership = await prisma.membership.findUniqueOrThrow({
      where: {
        userId_organizationId: {
          userId: createdUser.id,
          organizationId: workspace.organization.id,
        },
      },
    });
    expect(membership).toMatchObject({ roleId: role.id, status: MembershipStatus.ACTIVE });
    const [joinedEntry] = await activityEntriesFor(
      workspace.brand.id,
      BrandActivityAction.STAFF_JOINED,
    );
    expect(joinedEntry).toMatchObject({
      actorUserId: createdUser.id,
      actorBrandRole: BrandRole.STAFF,
    });
  });
});

describe("only the brand owner manages staff and roles", () => {
  it.each([
    ["invite someone", "post", "/api/crm/invites"],
    ["create a role", "post", "/api/crm/roles"],
  ] as const)(
    "refuses a staff member with the permission who tries to %s",
    async (_label, method, path) => {
      const workspace = await setUpWorkspace();
      const managementRole = await prisma.role.create({
        data: {
          organizationId: workspace.organization.id,
          name: "Staff manager",
          permissions: {
            create: STAFF_MANAGEMENT_PERMISSION_KEYS.map((permissionKey) => ({ permissionKey })),
          },
        },
      });
      const { staff } = await joinAsStaff(workspace, managementRole.name);
      const memberRole = await findRoleByName(workspace.organization.id, "Member");

      const response = await asWorkspaceMember(
        workspace,
        method,
        path,
        staff.id,
        UserRole.CUSTOMER,
      ).send({
        email: `blocked-${randomUUID()}@outfiqe.test`,
        roleId: memberRole.id,
        name: "Blocked role",
        permissionKeys: ["products:view"],
      });

      expect(response.status).toBe(403);
      expect(response.body.code).toBe("BRAND_OWNER_ONLY");
      expect(
        await prisma.organizationInvite.count({
          where: { organizationId: workspace.organization.id },
        }),
      ).toBe(0);
      expect(
        await prisma.role.count({
          where: { organizationId: workspace.organization.id, name: "Blocked role" },
        }),
      ).toBe(0);
      const [deniedEntry] = await prisma.brandActivityLog.findMany({
        where: {
          brandId: workspace.brand.id,
          action: BrandActivityAction.PERMISSION_DENIED,
          actorUserId: staff.id,
        },
      });
      expect(deniedEntry).toMatchObject({
        outcome: BrandActivityOutcome.DENIED,
        attemptedPermission: OWNER_ONLY_ATTEMPT,
        actorBrandRole: BrandRole.STAFF,
      });
    },
  );

  it("refuses a staff member with the permission who tries to change or remove a colleague", async () => {
    const workspace = await setUpWorkspace();
    const managementRole = await prisma.role.create({
      data: {
        organizationId: workspace.organization.id,
        name: "Staff manager",
        permissions: {
          create: STAFF_MANAGEMENT_PERMISSION_KEYS.map((permissionKey) => ({ permissionKey })),
        },
      },
    });
    const { staff } = await joinAsStaff(workspace, managementRole.name);
    const colleague = await joinAsStaff(workspace, "Member");

    const response = await asWorkspaceMember(
      workspace,
      "patch",
      `/api/crm/members/${colleague.membership.id}`,
      staff.id,
      UserRole.CUSTOMER,
    ).send({ status: MembershipStatus.DEACTIVATED });

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("BRAND_OWNER_ONLY");
    const stored = await prisma.membership.findUniqueOrThrow({
      where: { id: colleague.membership.id },
    });
    expect(stored.status).toBe(MembershipStatus.ACTIVE);
  });

  it("lets the owner create, update and delete a custom role with brand permissions", async () => {
    const workspace = await setUpWorkspace();

    const created = await asOwner(workspace, "post", "/api/crm/roles").send({
      name: "Stock checker",
      permissionKeys: ["products:view", "stock:manage"],
    });
    expect(created.status).toBe(201);
    const roleId: string = created.body.data.id;

    const updated = await asOwner(workspace, "patch", `/api/crm/roles/${roleId}`).send({
      name: "Stock lead",
      permissionKeys: ["products:view", "stock:manage", "orders:view"],
    });
    expect(updated.status).toBe(200);

    const deleted = await asOwner(workspace, "delete", `/api/crm/roles/${roleId}`);
    expect(deleted.status).toBe(200);

    const actions = (
      await prisma.brandActivityLog.findMany({
        where: { brandId: workspace.brand.id, targetId: roleId },
        orderBy: { createdAt: "asc" },
      })
    ).map(({ action }) => action);
    expect(actions).toEqual([
      BrandActivityAction.ROLE_CREATED,
      BrandActivityAction.ROLE_UPDATED,
      BrandActivityAction.ROLE_DELETED,
    ]);
  });

  it("refuses owner-only permissions as role permissions", async () => {
    const workspace = await setUpWorkspace();

    const response = await asOwner(workspace, "post", "/api/crm/roles").send({
      name: "Sneaky",
      permissionKeys: ["withdrawals:request"],
    });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("INVALID_PERMISSION_KEYS");
  });
});

describe("changing and removing brand staff", () => {
  it("records a role change, a removal and a reactivation, and ends access the moment they are removed", async () => {
    const workspace = await setUpWorkspace();
    const { staff, membership } = await joinAsStaff(workspace, "Member");
    const viewerRole = await findRoleByName(workspace.organization.id, "Viewer");
    const memberPath = `/api/crm/members/${membership.id}`;

    const stillWorking = await asWorkspaceMember(
      workspace,
      "get",
      "/api/crm/organization",
      staff.id,
      UserRole.CUSTOMER,
    );
    expect(stillWorking.status).toBe(200);

    const roleChange = await asOwner(workspace, "patch", memberPath).send({
      roleId: viewerRole.id,
    });
    expect(roleChange.status).toBe(200);
    const [roleChangedEntry] = await activityEntriesFor(
      workspace.brand.id,
      BrandActivityAction.STAFF_ROLE_CHANGED,
    );
    expect(roleChangedEntry).toMatchObject({
      actorUserId: workspace.owner.id,
      targetId: membership.id,
      changes: { role: { from: "Member", to: "Viewer" } },
    });

    const removal = await asOwner(workspace, "patch", memberPath).send({
      status: MembershipStatus.DEACTIVATED,
    });
    expect(removal.status).toBe(200);
    expect(eventBus.publish).toHaveBeenCalledWith("crm.membership.ended", {
      organizationId: workspace.organization.id,
      userId: staff.id,
    });
    expect(
      await activityEntriesFor(workspace.brand.id, BrandActivityAction.STAFF_REMOVED),
    ).toHaveLength(1);

    const afterRemoval = await asWorkspaceMember(
      workspace,
      "get",
      "/api/crm/organization",
      staff.id,
      UserRole.CUSTOMER,
    );
    expect(afterRemoval.status).toBe(403);

    const reactivation = await asOwner(workspace, "patch", memberPath).send({
      status: MembershipStatus.ACTIVE,
    });
    expect(reactivation.status).toBe(200);
    expect(
      await activityEntriesFor(workspace.brand.id, BrandActivityAction.STAFF_REACTIVATED),
    ).toHaveLength(1);
  });

  it("tells the brand owner about each role change, removal and reactivation", async () => {
    const workspace = await setUpWorkspace();
    const { staff, membership } = await joinAsStaff(workspace, "Member");
    const viewerRole = await findRoleByName(workspace.organization.id, "Viewer");
    const memberPath = `/api/crm/members/${membership.id}`;
    const staffChangeEvent = (change: string, roleName: string | null) => [
      "brand.staff.access.changed",
      {
        organizationId: workspace.organization.id,
        memberUserId: staff.id,
        actorUserId: workspace.owner.id,
        change,
        roleName,
      },
    ];

    await asOwner(workspace, "patch", memberPath).send({ roleId: viewerRole.id });
    await asOwner(workspace, "patch", memberPath).send({ status: MembershipStatus.DEACTIVATED });
    await asOwner(workspace, "patch", memberPath).send({ status: MembershipStatus.ACTIVE });

    expect(eventBus.publish).toHaveBeenCalledWith(...staffChangeEvent("ROLE_CHANGED", "Viewer"));
    expect(eventBus.publish).toHaveBeenCalledWith(...staffChangeEvent("DEACTIVATED", null));
    expect(eventBus.publish).toHaveBeenCalledWith(...staffChangeEvent("REACTIVATED", null));
  });

  it("records a revoked invite", async () => {
    const workspace = await setUpWorkspace();
    const { invite } = await createPendingInvite(
      workspace,
      `revoked-${randomUUID()}@outfiqe.test`,
      "Member",
    );

    const response = await asOwner(workspace, "delete", `/api/crm/invites/${invite.id}`);

    expect(response.status).toBe(200);
    const [revokedEntry] = await activityEntriesFor(
      workspace.brand.id,
      BrandActivityAction.STAFF_INVITE_REVOKED,
    );
    expect(revokedEntry).toMatchObject({ actorUserId: workspace.owner.id, targetId: invite.id });
  });
});
