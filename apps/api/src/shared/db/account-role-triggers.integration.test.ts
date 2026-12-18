import { describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import { BrandRole, UserRole } from "#generated/prisma/enums.js";
import {
  addMembership,
  createBrand,
  createBrandOwner,
  createCustomerUser,
  createStaffUser,
  seedOrganization,
} from "#test/integration/crm-access-fixtures.js";

const ROLE_TRIGGER_MESSAGE = {
  brandMembershipNeedsBrandOwner: "only a brand owner account can belong to a brand",
  roleFixedWithMemberships: "cannot change role",
  organizationMembershipNeedsStaffOrBrandOwner:
    "only a staff or brand owner account can belong to an organization",
  brandWorkspaceRefusesAccountType: "this account type cannot belong to a brand workspace",
  brandOwnerOnlyInOwnBrandWorkspace:
    "a brand owner can only belong to the workspace of the brand they own",
} as const;

describe("one account, one role database triggers", () => {
  it("lets a brand owner account join a brand", async () => {
    const brand = await createBrand("Trigger Brand");

    const owner = await createBrandOwner(brand.id);

    expect(
      await prisma.brandMembership.count({ where: { userId: owner.id, brandId: brand.id } }),
    ).toBe(1);
  });

  it.each([UserRole.CUSTOMER, UserRole.ADMIN, UserRole.TENANT_STAFF, UserRole.RIDER])(
    "refuses to put a %s account into a brand",
    async (role) => {
      const brand = await createBrand("Refusing Brand");
      const account = await createCustomerUser("Refused Member");
      await prisma.user.update({ where: { id: account.id }, data: { role } });

      await expect(
        prisma.brandMembership.create({
          data: { userId: account.id, brandId: brand.id, role: BrandRole.OWNER },
        }),
      ).rejects.toThrow(ROLE_TRIGGER_MESSAGE.brandMembershipNeedsBrandOwner);
    },
  );

  it("refuses to move a brand membership onto a non-brand-owner account", async () => {
    const brand = await createBrand("Moved Membership Brand");
    const owner = await createBrandOwner(brand.id);
    const shopper = await createCustomerUser("Membership Taker");

    await expect(
      prisma.brandMembership.update({
        where: { userId_brandId: { userId: owner.id, brandId: brand.id } },
        data: { userId: shopper.id },
      }),
    ).rejects.toThrow(ROLE_TRIGGER_MESSAGE.brandMembershipNeedsBrandOwner);
  });

  it("refuses to change the role of an account that belongs to a brand", async () => {
    const brand = await createBrand("Role Locked Brand");
    const owner = await createBrandOwner(brand.id);

    await expect(
      prisma.user.update({ where: { id: owner.id }, data: { role: UserRole.CUSTOMER } }),
    ).rejects.toThrow(ROLE_TRIGGER_MESSAGE.roleFixedWithMemberships);
  });

  it("refuses to change the role of an account that has a CRM membership", async () => {
    const { organization, memberRole } = await seedOrganization();
    const staff = await createStaffUser("Role Locked Staff");
    await addMembership(organization.id, staff.id, memberRole.id);

    await expect(
      prisma.user.update({ where: { id: staff.id }, data: { role: UserRole.CUSTOMER } }),
    ).rejects.toThrow(ROLE_TRIGGER_MESSAGE.roleFixedWithMemberships);
  });

  it.each([UserRole.ADMIN, UserRole.TENANT_STAFF, UserRole.BRAND_OWNER])(
    "lets a %s account join an organization",
    async (role) => {
      const { organization, memberRole } = await seedOrganization();
      const account = await createCustomerUser("Organization Member");
      await prisma.user.update({ where: { id: account.id }, data: { role } });

      await addMembership(organization.id, account.id, memberRole.id);

      expect(
        await prisma.membership.count({
          where: { userId: account.id, organizationId: organization.id },
        }),
      ).toBe(1);
    },
  );

  it.each([UserRole.CUSTOMER, UserRole.RIDER])(
    "refuses to put a %s account into an organization",
    async (role) => {
      const { organization, memberRole } = await seedOrganization();
      const account = await createCustomerUser("Refused Organization Member");
      await prisma.user.update({ where: { id: account.id }, data: { role } });

      await expect(addMembership(organization.id, account.id, memberRole.id)).rejects.toThrow(
        ROLE_TRIGGER_MESSAGE.organizationMembershipNeedsStaffOrBrandOwner,
      );
    },
  );

  describe("brand workspaces", () => {
    it("lets a shopper account join as brand staff", async () => {
      const brand = await createBrand("Shopper Staff Brand");
      const { organization, memberRole } = await seedOrganization({ linkedBrandId: brand.id });
      const shopper = await createCustomerUser("Shopper Staff");

      await addMembership(organization.id, shopper.id, memberRole.id);

      expect(
        await prisma.membership.count({
          where: { userId: shopper.id, organizationId: organization.id },
        }),
      ).toBe(1);
    });

    it("lets an admin account join to onboard the brand", async () => {
      const brand = await createBrand("Onboarding Admin Brand");
      const { organization, memberRole } = await seedOrganization({ linkedBrandId: brand.id });
      const admin = await createStaffUser("Onboarding Admin");

      await addMembership(organization.id, admin.id, memberRole.id);

      expect(
        await prisma.membership.count({
          where: { userId: admin.id, organizationId: organization.id },
        }),
      ).toBe(1);
    });

    it("lets the brand's own owner join its workspace", async () => {
      const brand = await createBrand("Own Owner Brand");
      const { organization, memberRole } = await seedOrganization({ linkedBrandId: brand.id });
      const owner = await createBrandOwner(brand.id);

      await addMembership(organization.id, owner.id, memberRole.id);

      expect(
        await prisma.membership.count({
          where: { userId: owner.id, organizationId: organization.id },
        }),
      ).toBe(1);
    });

    it("refuses another brand's owner", async () => {
      const brand = await createBrand("Host Brand");
      const otherBrand = await createBrand("Other Brand");
      const { organization, memberRole } = await seedOrganization({ linkedBrandId: brand.id });
      const otherOwner = await createBrandOwner(otherBrand.id);

      await expect(addMembership(organization.id, otherOwner.id, memberRole.id)).rejects.toThrow(
        ROLE_TRIGGER_MESSAGE.brandOwnerOnlyInOwnBrandWorkspace,
      );
    });

    it.each([UserRole.TENANT_STAFF, UserRole.RIDER])("refuses a %s account", async (role) => {
      const brand = await createBrand("Refusing Workspace Brand");
      const { organization, memberRole } = await seedOrganization({ linkedBrandId: brand.id });
      const account = await createCustomerUser("Refused Workspace Member");
      await prisma.user.update({ where: { id: account.id }, data: { role } });

      await expect(addMembership(organization.id, account.id, memberRole.id)).rejects.toThrow(
        ROLE_TRIGGER_MESSAGE.brandWorkspaceRefusesAccountType,
      );
    });

    it("refuses to move a workspace membership onto a rider account", async () => {
      const brand = await createBrand("Moved Workspace Brand");
      const { organization, memberRole } = await seedOrganization({ linkedBrandId: brand.id });
      const shopper = await createCustomerUser("Workspace Shopper");
      const membership = await addMembership(organization.id, shopper.id, memberRole.id);
      const rider = await createCustomerUser("Workspace Rider");
      await prisma.user.update({ where: { id: rider.id }, data: { role: UserRole.RIDER } });

      await expect(
        prisma.membership.update({ where: { id: membership.id }, data: { userId: rider.id } }),
      ).rejects.toThrow(ROLE_TRIGGER_MESSAGE.brandWorkspaceRefusesAccountType);
    });

    it("refuses to change the role of a shopper while they are brand staff", async () => {
      const brand = await createBrand("Role Locked Workspace Brand");
      const { organization, memberRole } = await seedOrganization({ linkedBrandId: brand.id });
      const shopper = await createCustomerUser("Role Locked Shopper");
      await addMembership(organization.id, shopper.id, memberRole.id);

      await expect(
        prisma.user.update({ where: { id: shopper.id }, data: { role: UserRole.RIDER } }),
      ).rejects.toThrow(ROLE_TRIGGER_MESSAGE.roleFixedWithMemberships);
    });
  });

  it("refuses to move an organization membership onto a shopper account", async () => {
    const { organization, memberRole } = await seedOrganization();
    const staff = await createStaffUser("Membership Giver");
    const membership = await addMembership(organization.id, staff.id, memberRole.id);
    const shopper = await createCustomerUser("Membership Receiver");

    await expect(
      prisma.membership.update({ where: { id: membership.id }, data: { userId: shopper.id } }),
    ).rejects.toThrow(ROLE_TRIGGER_MESSAGE.organizationMembershipNeedsStaffOrBrandOwner);
  });

  it("allows an account without memberships to change role and other fields freely", async () => {
    const shopper = await createCustomerUser("Free Mover");

    const promoted = await prisma.user.update({
      where: { id: shopper.id },
      data: { role: UserRole.BRAND_OWNER },
    });

    expect(promoted.role).toBe(UserRole.BRAND_OWNER);
  });

  it("allows updating other fields, or re-saving the same role, on an account with memberships", async () => {
    const brand = await createBrand("Same Role Brand");
    const owner = await createBrandOwner(brand.id);

    const updated = await prisma.user.update({
      where: { id: owner.id },
      data: { role: UserRole.BRAND_OWNER, name: "Renamed Owner" },
    });

    expect(updated.name).toBe("Renamed Owner");
  });
});
