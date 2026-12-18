import { WORKSPACE_TRIAL_LIMITS } from "@outfiqe/utils";
import { describe, expect, it } from "vitest";

import { grantOrganizationTrialSchema, organizationIdParamsSchema } from "./crm-access.schemas.js";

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
