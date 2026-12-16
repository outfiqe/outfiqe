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
