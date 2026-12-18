import request from "supertest";
import { describe, expect, it } from "vitest";

import { UserRole } from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import {
  addMembership,
  createBrand,
  createCustomerUser,
  createStaffUser,
  seedOrganization,
} from "#test/integration/crm-access-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const OK_STATUS = 200;
const UNAUTHORIZED_STATUS = 401;
const MY_WORKSPACES_PATH = "/api/crm/my-workspaces";

const bearerFor = (userId: string, role: UserRole) =>
  `Bearer ${generateTokenpair({ sub: userId, role }).accessToken}`;

describe("GET /api/crm/my-workspaces", () => {
  it("requires a signed-in user", async () => {
    const response = await request(testApp).get(MY_WORKSPACES_PATH);

    expect(response.status).toBe(UNAUTHORIZED_STATUS);
  });

  it("lists only the caller's active workspaces, flagging brand workspaces", async () => {
    const person = await createStaffUser("Workspace Person");
    const brand = await createBrand("Switcher Atelier");
    const brandWorkspace = await seedOrganization({ linkedBrandId: brand.id });
    const plainWorkspace = await seedOrganization();
    const deactivatedWorkspace = await seedOrganization();
    const strangersWorkspace = await seedOrganization();
    await addMembership(brandWorkspace.organization.id, person.id, brandWorkspace.memberRole.id);
    await addMembership(plainWorkspace.organization.id, person.id, plainWorkspace.memberRole.id);
    await addMembership(
      deactivatedWorkspace.organization.id,
      person.id,
      deactivatedWorkspace.memberRole.id,
      "DEACTIVATED",
    );

    const response = await request(testApp)
      .get(MY_WORKSPACES_PATH)
      .set("Authorization", bearerFor(person.id, UserRole.ADMIN));

    expect(response.status).toBe(OK_STATUS);
    expect(response.body.data).toEqual([
      {
        id: brandWorkspace.organization.id,
        name: brandWorkspace.organization.name,
        subdomain: brandWorkspace.organization.subdomain,
        isBrandWorkspace: true,
      },
      {
        id: plainWorkspace.organization.id,
        name: plainWorkspace.organization.name,
        subdomain: plainWorkspace.organization.subdomain,
        isBrandWorkspace: false,
      },
    ]);
    expect(JSON.stringify(response.body)).not.toContain(strangersWorkspace.organization.id);
  });

  it("lists a shopper's brand workspace", async () => {
    const shopper = await createCustomerUser("Brand Helper");
    const brand = await createBrand("Helper Atelier");
    const brandWorkspace = await seedOrganization({ linkedBrandId: brand.id });
    await addMembership(brandWorkspace.organization.id, shopper.id, brandWorkspace.memberRole.id);

    const response = await request(testApp)
      .get(MY_WORKSPACES_PATH)
      .set("Authorization", bearerFor(shopper.id, UserRole.CUSTOMER));

    expect(response.status).toBe(OK_STATUS);
    expect(response.body.data).toEqual([
      {
        id: brandWorkspace.organization.id,
        name: brandWorkspace.organization.name,
        subdomain: brandWorkspace.organization.subdomain,
        isBrandWorkspace: true,
      },
    ]);
  });

  it("returns an empty list for someone who belongs to no workspace", async () => {
    const person = await createCustomerUser("Loner");

    const response = await request(testApp)
      .get(MY_WORKSPACES_PATH)
      .set("Authorization", bearerFor(person.id, UserRole.CUSTOMER));

    expect(response.status).toBe(OK_STATUS);
    expect(response.body.data).toEqual([]);
  });
});
