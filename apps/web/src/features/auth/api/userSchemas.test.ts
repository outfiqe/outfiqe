import { describe, expect, it } from "vitest";

import { CreatorStatus, UserRole } from "../types";
import { brandUserSchema, customerUserSchema, toUserSession } from "./userSchemas";

describe("toUserSession", () => {
  it("carries the handle through for a customer/creator user", () => {
    const user = customerUserSchema.parse({
      id: "user-1",
      name: "Sabin Shrestha",
      handle: "sabinshrestha0",
      email: "creator1@example.com",
      phone: "9812345678",
      avatarUrl: null,
      role: UserRole.CUSTOMER,
      isCreator: true,
      creatorStatus: CreatorStatus.APPROVED,
      hasPassword: true,
    });

    expect(toUserSession(user).handle).toBe("sabinshrestha0");
  });

  it("leaves the handle undefined when the API response omits it", () => {
    const user = customerUserSchema.parse({
      id: "user-1",
      name: "Sabin Shrestha",
      email: "creator1@example.com",
      phone: null,
      avatarUrl: null,
      role: UserRole.CUSTOMER,
      isCreator: false,
      creatorStatus: CreatorStatus.NONE,
      hasPassword: true,
    });

    expect(toUserSession(user).handle).toBeUndefined();
  });

  it("leaves the handle undefined for a brand user, which has no handle field", () => {
    const user = brandUserSchema.parse({
      id: "brand-user-1",
      name: "Brand Owner",
      email: "owner@brand.com",
      phone: null,
      avatarUrl: null,
      role: UserRole.BRAND_OWNER,
      brandId: "brand-1",
    });

    expect(toUserSession(user).handle).toBeUndefined();
  });

  it("carries a brand user's real phone number through, instead of always reporting none", () => {
    const user = brandUserSchema.parse({
      id: "brand-user-1",
      name: "Brand Owner",
      email: "owner@brand.com",
      phone: "9828282824",
      avatarUrl: null,
      role: UserRole.BRAND_OWNER,
      brandId: "brand-1",
    });

    expect(toUserSession(user).phone).toBe("9828282824");
  });

  it("carries accountSetupRequired through for a customer and defaults it to false", () => {
    const customer = {
      id: "user-1",
      name: "Sita Rai",
      handle: "sita_rai",
      email: "sita@outfiqe.test",
      phone: null,
      avatarUrl: null,
      role: UserRole.CUSTOMER,
      isCreator: false,
      creatorStatus: "NONE",
      hasPassword: false,
    };

    expect(
      toUserSession(customerUserSchema.parse({ ...customer, accountSetupRequired: true }))
        .accountSetupRequired,
    ).toBe(true);
    expect(toUserSession(customerUserSchema.parse(customer)).accountSetupRequired).toBe(false);
  });

  it("carries hasCrmAccess through for a brand user who has a CRM membership", () => {
    const user = brandUserSchema.parse({
      id: "brand-user-1",
      name: "Brand Owner",
      email: "owner@brand.com",
      phone: null,
      avatarUrl: null,
      role: UserRole.BRAND_OWNER,
      brandId: "brand-1",
      hasCrmAccess: true,
    });

    expect(toUserSession(user).hasCrmAccess).toBe(true);
  });

  it("carries the workspace address through and defaults it to none", () => {
    const owner = {
      id: "brand-user-1",
      name: "Brand Owner",
      email: "owner@brand.com",
      phone: null,
      avatarUrl: null,
      role: UserRole.BRAND_OWNER,
      brandId: "brand-1",
    };

    expect(
      toUserSession(brandUserSchema.parse({ ...owner, crmHomeSubdomain: "kastha" }))
        .crmHomeSubdomain,
    ).toBe("kastha");
    expect(toUserSession(brandUserSchema.parse(owner)).crmHomeSubdomain).toBeNull();
  });

  it("defaults hasCrmAccess to false when the API response omits it", () => {
    const user = customerUserSchema.parse({
      id: "user-1",
      name: "Sabin Shrestha",
      email: "creator1@example.com",
      phone: null,
      avatarUrl: null,
      role: UserRole.CUSTOMER,
      isCreator: false,
      creatorStatus: CreatorStatus.NONE,
      hasPassword: true,
    });

    expect(toUserSession(user).hasCrmAccess).toBe(false);
  });
});
