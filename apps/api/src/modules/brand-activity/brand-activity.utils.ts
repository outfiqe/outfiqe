import { isDeepStrictEqual } from "node:util";

import type { Request, Response } from "express";

import { requireAuthPrincipal } from "#middlewares/require-auth.js";

import type {
  ActivityChanges,
  BrandActor,
  BrandWorkspaceContext,
  ChangeValue,
  FieldChange,
  TrackedValue,
} from "./brand-activity.types.js";

export const buildBrandActor = (req: Request, res: Response): BrandActor => {
  const workspace = res.locals.brandWorkspace as BrandWorkspaceContext | undefined;
  return {
    userId: requireAuthPrincipal(res).userId,
    ipAddress: req.ip ?? null,
    ...(workspace ? { workspace } : {}),
  };
};

const toChangeValue = (value: TrackedValue): ChangeValue => {
  if (value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  return value;
};

export const diffTrackedFields = <Field extends string>(
  before: Record<Field, TrackedValue>,
  after: Record<Field, TrackedValue>,
  fields: readonly Field[],
): ActivityChanges => {
  const changes: ActivityChanges = {};
  for (const field of fields) {
    const from = toChangeValue(before[field]);
    const to = toChangeValue(after[field]);
    if (!isDeepStrictEqual(from, to)) changes[field] = { from, to };
  }
  return changes;
};

export const hasChanges = (changes: ActivityChanges): boolean => Object.keys(changes).length > 0;

export const toAddedField = (value: TrackedValue): FieldChange => ({
  from: null,
  to: toChangeValue(value),
});

export const toRemovedField = (value: TrackedValue): FieldChange => ({
  from: toChangeValue(value),
  to: null,
});
