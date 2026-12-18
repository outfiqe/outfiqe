import { BrandStaffChange } from "@outfiqe/types";

import { DomainEvents, eventBus } from "#events/event-bus.js";
import { MembershipStatus } from "#generated/prisma/enums.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";

import type { MembershipRecord, OrganizationRecord } from "./crm-access.types.js";

type StaffAccessChange = {
  previousMembership: MembershipRecord;
  updatedMembership: MembershipRecord;
  newRoleName: string | undefined;
  actor: BrandActor | undefined;
};

export const resolveStaffAccessChanges = ({
  previousMembership,
  updatedMembership,
}: Pick<StaffAccessChange, "previousMembership" | "updatedMembership">): Exclude<
  BrandStaffChange,
  typeof BrandStaffChange.JOINED
>[] => {
  const wasActive = previousMembership.status === MembershipStatus.ACTIVE;
  const isActive = updatedMembership.status === MembershipStatus.ACTIVE;
  return [
    ...(updatedMembership.roleId !== previousMembership.roleId
      ? [BrandStaffChange.ROLE_CHANGED]
      : []),
    ...(wasActive && !isActive ? [BrandStaffChange.DEACTIVATED] : []),
    ...(!wasActive && isActive ? [BrandStaffChange.REACTIVATED] : []),
  ];
};

export const announceBrandStaffAccessChanges = async (
  { id: organizationId, linkedBrandId }: Pick<OrganizationRecord, "id" | "linkedBrandId">,
  change: StaffAccessChange,
): Promise<void> => {
  if (!linkedBrandId) return;

  for (const staffChange of resolveStaffAccessChanges(change)) {
    await eventBus.publish(DomainEvents.BRAND_STAFF_ACCESS_CHANGED, {
      organizationId,
      memberUserId: change.updatedMembership.userId,
      actorUserId: change.actor?.userId ?? null,
      change: staffChange,
      roleName: change.newRoleName ?? null,
    });
  }
};
