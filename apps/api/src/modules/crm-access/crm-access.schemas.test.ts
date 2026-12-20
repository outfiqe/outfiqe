import { WORKSPACE_TRIAL_LIMITS } from "@outfiqe/utils";
import { describe, expect, it } from "vitest";

import {
  createOrganizationSchema,
  grantOrganizationTrialSchema,
  organizationIdParamsSchema,
} from "./crm-access.schemas.js";

describe("grantOrganizationTrialSchema", () => {
  it("accepts a trial length and a seat count within bounds", () => {
    expect(grantOrganizationTrialSchema.parse({ days: 45, staffSeats: 3 })).toEqual({
      days: 45,
      staffSeats: 3,
    });
  });

  it("defaults to the default number of staff seats", () => {
    expect(grantOrganizationTrialSchema.parse({ days: 30 }).staffSeats).toBe(
      WORKSPACE_TRIAL_LIMITS.DEFAULT_STAFF_SEATS,
    );
  });

  it("accepts the smallest and largest trial length", () => {
    expect(
      grantOrganizationTrialSchema.safeParse({ days: WORKSPACE_TRIAL_LIMITS.MIN_DAYS }).success,
    ).toBe(true);
    expect(
      grantOrganizationTrialSchema.safeParse({ days: WORKSPACE_TRIAL_LIMITS.MAX_DAYS }).success,
    ).toBe(true);
  });

  it("rejects a trial length outside the bounds", () => {
    expect(
      grantOrganizationTrialSchema.safeParse({ days: WORKSPACE_TRIAL_LIMITS.MIN_DAYS - 1 }).success,
    ).toBe(false);
    expect(
      grantOrganizationTrialSchema.safeParse({ days: WORKSPACE_TRIAL_LIMITS.MAX_DAYS + 1 }).success,
    ).toBe(false);
  });

  it("rejects a seat count outside the bounds", () => {
    expect(
      grantOrganizationTrialSchema.safeParse({
        days: 30,
        staffSeats: WORKSPACE_TRIAL_LIMITS.MIN_STAFF_SEATS - 1,
      }).success,
    ).toBe(false);
    expect(
      grantOrganizationTrialSchema.safeParse({
        days: 30,
        staffSeats: WORKSPACE_TRIAL_LIMITS.MAX_STAFF_SEATS + 1,
      }).success,
    ).toBe(false);
  });

  it("rejects fractional and non-numeric values", () => {
    expect(grantOrganizationTrialSchema.safeParse({ days: 1.5 }).success).toBe(false);
    expect(grantOrganizationTrialSchema.safeParse({ days: "30" }).success).toBe(false);
    expect(grantOrganizationTrialSchema.safeParse({ days: 30, staffSeats: 2.5 }).success).toBe(
      false,
    );
    expect(grantOrganizationTrialSchema.safeParse({}).success).toBe(false);
  });
});

describe("organizationIdParamsSchema", () => {
  it("requires a uuid", () => {
    expect(organizationIdParamsSchema.safeParse({ organizationId: "not-a-uuid" }).success).toBe(
      false,
    );
    expect(
      organizationIdParamsSchema.safeParse({ organizationId: crypto.randomUUID() }).success,
    ).toBe(true);
  });
});

describe("createOrganizationSchema", () => {
  const BRAND_ID = "0b5b6a36-3f1f-4f6e-9f3e-3a8c2c1d7a10";
  const OWNER_ID = "7d0f1b64-5c8e-4b8f-8f55-2f5c1c9a4e21";
  const workspace = { name: "Aamo Studio", subdomain: "aamo" };

  it("accepts a workspace that is not linked to a brand and has no owner", () => {
    expect(createOrganizationSchema.safeParse(workspace).success).toBe(true);
  });

  it("accepts a brand's workspace with the brand owner", () => {
    expect(
      createOrganizationSchema.safeParse({
        ...workspace,
        linkedBrandId: BRAND_ID,
        targetOwnerUserId: OWNER_ID,
      }).success,
    ).toBe(true);
  });

  it("rejects a brand's workspace without an owner", () => {
    const result = createOrganizationSchema.safeParse({ ...workspace, linkedBrandId: BRAND_ID });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["targetOwnerUserId"]);
  });
});
