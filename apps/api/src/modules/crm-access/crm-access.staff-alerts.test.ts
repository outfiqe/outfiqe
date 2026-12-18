import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DomainEvents, eventBus } from "#events/event-bus.js";
import { MembershipStatus } from "#generated/prisma/enums.js";

import {
  announceBrandStaffAccessChanges,
  resolveStaffAccessChanges,
} from "./crm-access.staff-alerts.js";
import type { MembershipRecord } from "./crm-access.types.js";

const aMembership = (overrides: Partial<MembershipRecord> = {}): MembershipRecord => ({
  id: "membership-id",
  userId: "staff-id",
  organizationId: "organization-id",
  roleId: "role-id",
  status: MembershipStatus.ACTIVE,
  isPlatformSuperAdmin: false,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const brandWorkspace = { id: "organization-id", linkedBrandId: "brand-id" };
const actor = { userId: "manager-id", ipAddress: null };

describe("resolveStaffAccessChanges", () => {
  it("reports a role change, a deactivation and a reactivation", () => {
    expect(
      resolveStaffAccessChanges({
        previousMembership: aMembership(),
        updatedMembership: aMembership({ roleId: "other-role-id" }),
      }),
    ).toEqual(["ROLE_CHANGED"]);
    expect(
      resolveStaffAccessChanges({
        previousMembership: aMembership(),
        updatedMembership: aMembership({ status: MembershipStatus.DEACTIVATED }),
      }),
    ).toEqual(["DEACTIVATED"]);
    expect(
      resolveStaffAccessChanges({
        previousMembership: aMembership({ status: MembershipStatus.DEACTIVATED }),
        updatedMembership: aMembership(),
      }),
    ).toEqual(["REACTIVATED"]);
  });

  it("reports both changes made in one update", () => {
    expect(
      resolveStaffAccessChanges({
        previousMembership: aMembership({ status: MembershipStatus.DEACTIVATED }),
        updatedMembership: aMembership({ roleId: "other-role-id" }),
      }),
    ).toEqual(["ROLE_CHANGED", "REACTIVATED"]);
  });

  it("reports nothing when neither the role nor the access changed", () => {
    expect(
      resolveStaffAccessChanges({
        previousMembership: aMembership(),
        updatedMembership: aMembership(),
      }),
    ).toEqual([]);
  });
});

describe("announceBrandStaffAccessChanges", () => {
  beforeEach(() => {
    vi.spyOn(eventBus, "publish").mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("publishes one event per change, naming who made it and the new role", async () => {
    await announceBrandStaffAccessChanges(brandWorkspace, {
      previousMembership: aMembership(),
      updatedMembership: aMembership({ roleId: "other-role-id" }),
      newRoleName: "Pricing",
      actor,
    });

    expect(eventBus.publish).toHaveBeenCalledExactlyOnceWith(
      DomainEvents.BRAND_STAFF_ACCESS_CHANGED,
      {
        organizationId: "organization-id",
        memberUserId: "staff-id",
        actorUserId: "manager-id",
        change: "ROLE_CHANGED",
        roleName: "Pricing",
      },
    );
  });

  it("publishes nothing for a workspace that isn't a brand's", async () => {
    await announceBrandStaffAccessChanges(
      { id: "organization-id", linkedBrandId: null },
      {
        previousMembership: aMembership(),
        updatedMembership: aMembership({ status: MembershipStatus.DEACTIVATED }),
        newRoleName: undefined,
        actor,
      },
    );

    expect(eventBus.publish).not.toHaveBeenCalled();
  });

  it("leaves the actor and role empty when they aren't known", async () => {
    await announceBrandStaffAccessChanges(brandWorkspace, {
      previousMembership: aMembership(),
      updatedMembership: aMembership({ status: MembershipStatus.DEACTIVATED }),
      newRoleName: undefined,
      actor: undefined,
    });

    expect(eventBus.publish).toHaveBeenCalledWith(
      DomainEvents.BRAND_STAFF_ACCESS_CHANGED,
      expect.objectContaining({ actorUserId: null, roleName: null, change: "DEACTIVATED" }),
    );
  });
});
