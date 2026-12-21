import { addDays } from "date-fns/addDays";

import { IS_PROD } from "../src/config/app-env.js";
import {
  BrandRole,
  CreatorStatus,
  CrmBillingProvider,
  MembershipStatus,
  SubscriptionInvoiceStatus,
  SubscriptionStatus,
  UserRole,
} from "../src/generated/prisma/enums.js";
import {
  BRAND_WORKSPACE_ROLE_NAME,
  BUILT_IN_ROLE_NAME,
  BUILT_IN_ROLE_PERMISSIONS,
  PERMISSION_CATALOG,
  PLATFORM_ACCESS_PERMISSION_KEY,
} from "../src/modules/crm-access/crm-access.constants.js";
import { crmOrganizationRepository } from "../src/modules/crm-access/organizations/organization.repository.js";
import { CRM_PLAN_CATALOG, CRM_PLAN_ID } from "../src/modules/crm-billing/crm-billing.constants.js";
import { PLATFORM_PERMISSION_CATALOG } from "../src/modules/platform-access/platform-access.constants.js";
import { prisma } from "../src/shared/db/prisma.js";
import { hashPassword } from "../src/shared/utils/password.utils.js";

const TRIAL_LENGTH_DAYS = 60;
const DEFAULT_ORGANIZATION_SUBDOMAIN = "outfiqe";
const DEMO_ACCOUNT_PASSWORD = "demo-password-123";

const DEMO_ACCOUNT_KIND = {
  SHOPPER: "shopper",
  MUSE: "muse",
  BRAND_OWNER: "brand-owner",
  OUTFIQE_ADMIN: "outfiqe-admin",
} as const;

type DemoAccountKind = (typeof DEMO_ACCOUNT_KIND)[keyof typeof DEMO_ACCOUNT_KIND];

type DemoAccountSeed = { name: string; email: string; phone: string; kind: DemoAccountKind };

type DemoWorkspaceMemberSeed = {
  account: DemoAccountSeed;
  roleName: string;
  status: MembershipStatus;
};

type DemoBrandWorkspaceSeed = {
  name: string;
  subdomain: string;
  linkedBrandName: string;
  owner: DemoAccountSeed;
  staff: DemoWorkspaceMemberSeed[];
};

const MERIDIAN_SUBDOMAIN = "meridian";
const MERIDIAN_PAID_STAFF_SEATS = 8;

const OUTFIQE_OPS_ADMIN: DemoAccountSeed = {
  name: "Outfiqe Ops Admin",
  email: "ops.admin@outfiqe.test",
  phone: "9841000010",
  kind: DEMO_ACCOUNT_KIND.OUTFIQE_ADMIN,
};

const OUTFIQE_BRAND_SUPPORT_ADMIN: DemoAccountSeed = {
  name: "Outfiqe Brand Support",
  email: "brand.support@outfiqe.test",
  phone: "9841000011",
  kind: DEMO_ACCOUNT_KIND.OUTFIQE_ADMIN,
};

const PRAPTI_BASNET: DemoAccountSeed = {
  name: "Prapti Basnet",
  email: "prapti.basnet@nordaystudio.test",
  phone: "9841000004",
  kind: DEMO_ACCOUNT_KIND.SHOPPER,
};

const DEMO_SHOPPER_ONLY: DemoAccountSeed = {
  name: "Asmita Gurung",
  email: "asmita.gurung@shopper.test",
  phone: "9841000012",
  kind: DEMO_ACCOUNT_KIND.SHOPPER,
};

const DEMO_BRAND_WORKSPACES: DemoBrandWorkspaceSeed[] = [
  {
    name: "Meridian Apparel Co.",
    subdomain: MERIDIAN_SUBDOMAIN,
    linkedBrandName: "Kastha Studio",
    owner: {
      name: "Aasha Maharjan",
      email: "aasha.maharjan@meridianapparel.test",
      phone: "9841000006",
      kind: DEMO_ACCOUNT_KIND.BRAND_OWNER,
    },
    staff: [
      {
        account: {
          name: "Bipin Karki",
          email: "bipin.karki@meridianapparel.test",
          phone: "9841000001",
          kind: DEMO_ACCOUNT_KIND.SHOPPER,
        },
        roleName: BRAND_WORKSPACE_ROLE_NAME.MANAGER,
        status: MembershipStatus.ACTIVE,
      },
      {
        account: {
          name: "Sunita Adhikari",
          email: "sunita.adhikari@meridianapparel.test",
          phone: "9841000002",
          kind: DEMO_ACCOUNT_KIND.SHOPPER,
        },
        roleName: BRAND_WORKSPACE_ROLE_NAME.ORDER_HANDLER,
        status: MembershipStatus.ACTIVE,
      },
      {
        account: {
          name: "Nischal Rana",
          email: "nischal.rana@meridianapparel.test",
          phone: "9841000003",
          kind: DEMO_ACCOUNT_KIND.MUSE,
        },
        roleName: BRAND_WORKSPACE_ROLE_NAME.CATALOGUE_EDITOR,
        status: MembershipStatus.ACTIVE,
      },
      {
        account: PRAPTI_BASNET,
        roleName: BRAND_WORKSPACE_ROLE_NAME.VIEWER,
        status: MembershipStatus.ACTIVE,
      },
      {
        account: OUTFIQE_BRAND_SUPPORT_ADMIN,
        roleName: BRAND_WORKSPACE_ROLE_NAME.VIEWER,
        status: MembershipStatus.ACTIVE,
      },
    ],
  },
  {
    name: "Norday Studio",
    subdomain: "norday",
    linkedBrandName: "Nepa Threads",
    owner: {
      name: "Bikash Shakya",
      email: "bikash.shakya@nordaystudio.test",
      phone: "9841000007",
      kind: DEMO_ACCOUNT_KIND.BRAND_OWNER,
    },
    staff: [
      {
        account: PRAPTI_BASNET,
        roleName: BRAND_WORKSPACE_ROLE_NAME.MANAGER,
        status: MembershipStatus.ACTIVE,
      },
      {
        account: {
          name: "Suraj Thapa Magar",
          email: "suraj.thapamagar@nordaystudio.test",
          phone: "9841000005",
          kind: DEMO_ACCOUNT_KIND.SHOPPER,
        },
        roleName: BRAND_WORKSPACE_ROLE_NAME.ORDER_HANDLER,
        status: MembershipStatus.DEACTIVATED,
      },
    ],
  },
];

export const DEMO_WORKSPACE_BRAND_NAMES: ReadonlySet<string> = new Set(
  DEMO_BRAND_WORKSPACES.map(({ linkedBrandName }) => linkedBrandName),
);

async function seedPermissionCatalog() {
  for (const permission of [...PERMISSION_CATALOG, ...PLATFORM_PERMISSION_CATALOG]) {
    await prisma.permission.upsert({
      where: { key: permission.key },
      update: { label: permission.label, group: permission.group },
      create: permission,
    });
  }
}

async function seedOrganization() {
  const existing = await prisma.organization.findUnique({
    where: { subdomain: DEFAULT_ORGANIZATION_SUBDOMAIN },
  });
  if (existing) {
    if (existing.isPlatformOrg) return existing;
    return prisma.organization.update({
      where: { id: existing.id },
      data: { isPlatformOrg: true },
    });
  }

  return prisma.organization.create({
    data: {
      name: "Outfiqe",
      subdomain: DEFAULT_ORGANIZATION_SUBDOMAIN,
      isPlatformOrg: true,
      plan: "trial",
      trialEndsAt: addDays(new Date(), TRIAL_LENGTH_DAYS),
    },
  });
}

async function seedPlatformAccessGrant(organizationId: string) {
  const adminRole = await prisma.role.findFirst({
    where: { organizationId, name: BUILT_IN_ROLE_NAME.ADMIN },
  });
  if (!adminRole) return;

  const platformKeys = [
    PLATFORM_ACCESS_PERMISSION_KEY,
    ...PLATFORM_PERMISSION_CATALOG.map((permission) => permission.key),
  ];

  for (const permissionKey of platformKeys) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionKey: { roleId: adminRole.id, permissionKey } },
      update: {},
      create: { roleId: adminRole.id, permissionKey },
    });
  }
}

async function seedBuiltInRoles(organizationId: string) {
  for (const [roleName, permissionKeys] of Object.entries(BUILT_IN_ROLE_PERMISSIONS)) {
    const existing = await prisma.role.findFirst({ where: { organizationId, name: roleName } });
    if (existing) continue;

    await prisma.role.create({
      data: {
        organizationId,
        name: roleName,
        isBuiltIn: true,
        permissions: { create: permissionKeys.map((permissionKey) => ({ permissionKey })) },
      },
    });
  }
}

async function seedSuperAdmin(
  organizationId: string,
  currentSuperAdminMembershipId: string | null,
) {
  if (currentSuperAdminMembershipId) return;

  const adminUser = await prisma.user.findFirst({
    where: { role: UserRole.ADMIN },
    orderBy: { createdAt: "asc" },
  });
  if (!adminUser) {
    console.warn("Skipping CRM SUPERADMIN seed — no ADMIN user exists yet.");
    return;
  }

  const adminRole = await prisma.role.findFirst({
    where: { organizationId, name: BUILT_IN_ROLE_NAME.ADMIN },
  });
  if (!adminRole) {
    console.warn("Skipping CRM SUPERADMIN seed — built-in Admin role wasn't seeded yet.");
    return;
  }

  const membership = await prisma.membership.upsert({
    where: { userId_organizationId: { userId: adminUser.id, organizationId } },
    update: {},
    create: { userId: adminUser.id, organizationId, roleId: adminRole.id, status: "ACTIVE" },
  });

  await prisma.organization.update({
    where: { id: organizationId },
    data: { superAdminMembershipId: membership.id },
  });
}

const PLATFORM_CO_FOUNDER_LOCAL_PARTS = [
  "prapti.bidari",
  "mun.khatiwada",
  "anjesh.ghimire",
  "admin",
];

export const platformCoFounderEmails = (): string[] => {
  const override = process.env.PLATFORM_CO_FOUNDER_EMAILS?.trim();
  if (override) {
    return override
      .split(",")
      .map((email) => email.trim())
      .filter(Boolean);
  }
  const domain = IS_PROD ? "outfiqe.com" : "outfiqe.local";
  return PLATFORM_CO_FOUNDER_LOCAL_PARTS.map((localPart) => `${localPart}@${domain}`);
};

async function seedPlatformCoFounders(organizationId: string) {
  for (const email of platformCoFounderEmails()) {
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (!user) {
      console.warn(`Skipping co-founder seed for ${email} — no user with that email.`);
      continue;
    }

    const membership = await prisma.membership.findUnique({
      where: { userId_organizationId: { userId: user.id, organizationId } },
      select: { id: true, status: true },
    });
    if (!membership || membership.status !== "ACTIVE") {
      console.warn(`Skipping co-founder seed for ${email} — no active platform membership.`);
      continue;
    }

    await prisma.membership.update({
      where: { id: membership.id },
      data: { isPlatformSuperAdmin: true },
    });
  }
}

async function seedPlatformStaffMemberships(organizationId: string) {
  const memberRole = await prisma.role.findFirst({
    where: { organizationId, name: BUILT_IN_ROLE_NAME.MEMBER },
  });
  if (!memberRole) {
    console.warn(
      "Skipping platform staff membership backfill — built-in Member role wasn't seeded yet.",
    );
    return;
  }

  const unaffiliatedAdmins = await prisma.user.findMany({
    where: { role: UserRole.ADMIN, crmMemberships: { none: {} } },
  });

  for (const admin of unaffiliatedAdmins) {
    await prisma.membership.upsert({
      where: { userId_organizationId: { userId: admin.id, organizationId } },
      update: {},
      create: { userId: admin.id, organizationId, roleId: memberRole.id, status: "ACTIVE" },
    });
  }
}

const USER_ROLE_BY_DEMO_ACCOUNT_KIND: Record<DemoAccountKind, UserRole> = {
  [DEMO_ACCOUNT_KIND.SHOPPER]: UserRole.CUSTOMER,
  [DEMO_ACCOUNT_KIND.MUSE]: UserRole.CUSTOMER,
  [DEMO_ACCOUNT_KIND.BRAND_OWNER]: UserRole.BRAND_OWNER,
  [DEMO_ACCOUNT_KIND.OUTFIQE_ADMIN]: UserRole.ADMIN,
};

async function seedDemoAccount(account: DemoAccountSeed) {
  const [emailLocalPart = account.email] = account.email.split("@");
  const isMuse = account.kind === DEMO_ACCOUNT_KIND.MUSE;

  return prisma.user.upsert({
    where: { email: account.email },
    update: {},
    create: {
      email: account.email,
      name: account.name,
      handle: emailLocalPart.replace(/\./g, "-"),
      phone: account.phone,
      passwordHash: await hashPassword(DEMO_ACCOUNT_PASSWORD),
      role: USER_ROLE_BY_DEMO_ACCOUNT_KIND[account.kind],
      emailVerified: true,
      ...(isMuse && { isCreator: true, creatorStatus: CreatorStatus.APPROVED }),
    },
  });
}

async function seedPlatformAdminMembership(
  platformOrganizationId: string,
  account: DemoAccountSeed,
  roleName: string,
) {
  const role = await prisma.role.findFirst({
    where: { organizationId: platformOrganizationId, name: roleName },
  });
  if (!role) {
    console.warn(`Skipping ${account.email} — the platform "${roleName}" role wasn't seeded yet.`);
    return;
  }

  const admin = await seedDemoAccount(account);
  await prisma.membership.upsert({
    where: { userId_organizationId: { userId: admin.id, organizationId: platformOrganizationId } },
    update: {},
    create: {
      userId: admin.id,
      organizationId: platformOrganizationId,
      roleId: role.id,
      status: MembershipStatus.ACTIVE,
    },
  });
}

async function seedDemoOutfiqeAdmins(platformOrganizationId: string) {
  await seedPlatformAdminMembership(
    platformOrganizationId,
    OUTFIQE_OPS_ADMIN,
    BUILT_IN_ROLE_NAME.ADMIN,
  );
  await seedPlatformAdminMembership(
    platformOrganizationId,
    OUTFIQE_BRAND_SUPPORT_ADMIN,
    BUILT_IN_ROLE_NAME.MEMBER,
  );
}

async function findBrandIdByName(brandName: string): Promise<string | null> {
  const brand = await prisma.brand.findFirst({ where: { name: brandName }, select: { id: true } });
  if (!brand) console.warn(`Demo workspace brand "${brandName}" not found — skipping it.`);
  return brand?.id ?? null;
}

async function seedDemoBrandOwner(brandId: string, owner: DemoAccountSeed) {
  const ownerUser = await seedDemoAccount(owner);
  await prisma.brandMembership.upsert({
    where: { userId_brandId: { userId: ownerUser.id, brandId } },
    update: {},
    create: { userId: ownerUser.id, brandId, role: BrandRole.OWNER },
  });
  return ownerUser;
}

async function findOrCreateDemoWorkspace(
  workspace: DemoBrandWorkspaceSeed,
  brandId: string,
  ownerUserId: string,
) {
  const existing = await prisma.organization.findUnique({
    where: { subdomain: workspace.subdomain },
  });
  if (existing) return existing;

  const { organization } = await prisma.$transaction((tx) =>
    crmOrganizationRepository.createOrganizationWithClient(tx, {
      name: workspace.name,
      subdomain: workspace.subdomain,
      superAdminUserId: ownerUserId,
      linkedBrandId: brandId,
      startsTrial: false,
    }),
  );
  return organization;
}

async function seedDemoWorkspaceMember(organizationId: string, member: DemoWorkspaceMemberSeed) {
  const role = await prisma.role.findFirst({
    where: { organizationId, name: member.roleName },
  });
  if (!role) {
    console.warn(`Skipping ${member.account.email} — role "${member.roleName}" not found.`);
    return;
  }

  const staffUser = await seedDemoAccount(member.account);
  await prisma.membership.upsert({
    where: { userId_organizationId: { userId: staffUser.id, organizationId } },
    update: {},
    create: { userId: staffUser.id, organizationId, roleId: role.id, status: member.status },
  });
}

async function seedDemoBrandWorkspaces() {
  for (const workspace of DEMO_BRAND_WORKSPACES) {
    const brandId = await findBrandIdByName(workspace.linkedBrandName);
    if (!brandId) continue;

    const ownerUser = await seedDemoBrandOwner(brandId, workspace.owner);
    const organization = await findOrCreateDemoWorkspace(workspace, brandId, ownerUser.id);

    for (const member of workspace.staff) {
      await seedDemoWorkspaceMember(organization.id, member);
    }
  }
}

async function seedDemoSubscriptions() {
  const meridian = await prisma.organization.findUnique({
    where: { subdomain: MERIDIAN_SUBDOMAIN },
  });
  if (!meridian) return;

  const existing = await prisma.subscription.findUnique({
    where: { organizationId: meridian.id },
  });
  if (existing) return;

  const seats = MERIDIAN_PAID_STAFF_SEATS;
  const periodStart = new Date();
  const periodEnd = addDays(periodStart, 30);
  const amount = CRM_PLAN_CATALOG[CRM_PLAN_ID.STARTER].pricePerSeatPerMonth * seats;

  const subscription = await prisma.subscription.create({
    data: {
      organizationId: meridian.id,
      plan: CRM_PLAN_ID.STARTER,
      status: SubscriptionStatus.ACTIVE,
      seats,
      currentPeriodEnd: periodEnd,
    },
  });

  await prisma.subscriptionInvoice.create({
    data: {
      subscriptionId: subscription.id,
      plan: CRM_PLAN_ID.STARTER,
      seats,
      amount,
      status: SubscriptionInvoiceStatus.PAID,
      periodStart,
      periodEnd,
      provider: CrmBillingProvider.ESEWA,
      initiatedAt: periodStart,
      paidAt: periodStart,
    },
  });
}

export async function seedPlatformCrm() {
  await seedPermissionCatalog();
  const organization = await seedOrganization();
  await seedBuiltInRoles(organization.id);
  await seedPlatformAccessGrant(organization.id);
  await seedSuperAdmin(organization.id, organization.superAdminMembershipId);
  await seedPlatformStaffMemberships(organization.id);
  await seedPlatformCoFounders(organization.id);
}

export async function seedCrmAccess() {
  await seedPlatformCrm();
  const platformOrganization = await seedOrganization();
  await seedDemoOutfiqeAdmins(platformOrganization.id);
  await seedDemoBrandWorkspaces();
  await seedDemoAccount(DEMO_SHOPPER_ONLY);
  await seedDemoSubscriptions();
}
