import request from "supertest";
import { describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import { createSignedInBrandMember } from "#test/integration/policy-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const saveDetails = (authHeader: string, details: Record<string, string>) =>
  request(testApp)
    .put("/api/platform/business-details")
    .set("Authorization", authHeader)
    .send(details);

describe("platform business details", () => {
  it("returns nothing before an admin fills any field", async () => {
    const response = await request(testApp).get("/api/business-details");

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data).toEqual({});
  });

  it("returns only the filled fields, replaces them on save and records an audit entry", async () => {
    const admin = await createAdminSession();
    await saveDetails(admin.authHeader, {
      legalName: "Example Business",
      contactEmail: "hello@example.com",
    });

    const saved = await saveDetails(admin.authHeader, {
      legalName: "Example Business",
      contactEmail: "",
    });
    const publicRead = await request(testApp).get("/api/business-details");

    expect(saved.status).toBe(HTTP_STATUS.OK);
    expect(publicRead.body.data).toEqual({ legalName: "Example Business" });
    expect(
      await prisma.platformAuditLog.count({
        where: { action: PLATFORM_AUDIT_ACTION.BUSINESS_DETAILS_UPDATED },
      }),
    ).toBe(2);
  });

  it("rejects an address that is not an email", async () => {
    const admin = await createAdminSession();

    const response = await saveDetails(admin.authHeader, { grievanceOfficerEmail: "nobody" });

    expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
  });

  it("refuses a save from someone outside the platform team", async () => {
    const owner = await createSignedInBrandMember();

    const response = await saveDetails(owner.authHeader, { legalName: "Example Business" });

    expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
  });
});
