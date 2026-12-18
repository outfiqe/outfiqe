import type {
  BrandActivityAction,
  BrandActivityOutcome,
  BrandRole,
} from "#generated/prisma/enums.js";

import type { BrandActivityArea } from "./brand-activity.constants.js";

export type ChangeValue =
  string | number | boolean | null | ChangeValue[] | { [field: string]: ChangeValue };

export type FieldChange = { from: ChangeValue; to: ChangeValue };

export type ActivityChanges = Record<string, FieldChange>;

export type TrackedValue = ChangeValue | Date | undefined;

export type BrandWorkspaceContext = {
  organizationId: string;
};

export type BrandActor = {
  userId: string;
  ipAddress: string | null;
  workspace?: BrandWorkspaceContext;
};

export type BrandActivityTarget = {
  type: string;
  id: string | null;
};

export type RecordBrandActivityInput = {
  brandId: string;
  actor: BrandActor;
  action: BrandActivityAction;
  target: BrandActivityTarget;
  changes?: ActivityChanges;
  outcome?: BrandActivityOutcome;
  attemptedPermission?: string;
};

export type BrandActivityFilters = {
  actorUserId?: string;
  area?: BrandActivityArea;
  from?: Date;
  to?: Date;
};

export type BrandActivityListParams = BrandActivityFilters & {
  cursor?: string;
  limit: number;
};

export type BrandActivityRecord = {
  id: string;
  action: BrandActivityAction;
  outcome: BrandActivityOutcome;
  attemptedPermission: string | null;
  actorUserId: string | null;
  actorName: string;
  actorAvatarUrl: string | null;
  actorBrandRole: BrandRole;
  targetType: string;
  targetId: string | null;
  changes: ActivityChanges;
  createdAt: Date;
};

export type BrandActivityPage = {
  entries: BrandActivityRecord[];
  nextCursor: string | null;
};

export type BrandActivityFilterOptions = {
  areas: BrandActivityArea[];
  actors: { id: string; name: string }[];
};
