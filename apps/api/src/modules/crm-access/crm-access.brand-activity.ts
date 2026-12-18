import type { BrandActivityAction } from "#generated/prisma/enums.js";
import { brandActivityRepository } from "#modules/brand-activity/brand-activity.repository.js";
import type {
  ActivityChanges,
  BrandActivityTarget,
  BrandActor,
} from "#modules/brand-activity/brand-activity.types.js";
import type { DbClient } from "#types/db.types.js";

import type { OrganizationRecord } from "./crm-access.types.js";

type BrandStaffActivity = {
  actor: BrandActor | undefined;
  action: BrandActivityAction;
  target: BrandActivityTarget;
  changes?: ActivityChanges;
};

export const recordBrandStaffActivity = async (
  client: DbClient,
  { linkedBrandId }: Pick<OrganizationRecord, "linkedBrandId">,
  { actor, action, target, changes }: BrandStaffActivity,
): Promise<void> => {
  if (!linkedBrandId) return;
  if (!actor) throw new Error("a brand workspace staff change needs an actor to attribute it to");

  await brandActivityRepository.insert(client, {
    brandId: linkedBrandId,
    actor,
    action,
    target,
    changes,
  });
};
