import { BrandPermission } from "#constants/enums/brand-permission.enum.js";
import { prisma } from "#db/prisma.js";
import { BrandActivityAction } from "#generated/prisma/enums.js";
import { requireBrandAccess } from "#lib/brand-guard.utils.js";
import { isUniqueConstraintError } from "#lib/prisma.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { BRAND_ACTIVITY_TARGET_TYPE } from "#modules/brand-activity/brand-activity.constants.js";
import { brandActivityRepository } from "#modules/brand-activity/brand-activity.repository.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";
import {
  diffTrackedFields,
  hasChanges,
  toAddedField,
  toRemovedField,
} from "#modules/brand-activity/brand-activity.utils.js";
import type { DbClient } from "#types/db.types.js";

import { SIZE_STANDARD_ACTIVITY_FIELDS } from "./size-standard.constants.js";
import { sizeStandardRepository } from "./size-standard.repository.js";
import type { CreateSizeStandardBody, UpdateSizeStandardBody } from "./size-standard.schemas.js";
import type { OwnedSizeStandardLabel, SizeStandardView } from "./size-standard.types.js";
import { toSizeStandardActivityState } from "./size-standard.utils.js";

const NOT_FOUND_STATUS = 404;
const CONFLICT_STATUS = 409;

const sizeStandardNotFound = (): AppError =>
  new AppError("SIZE_STANDARD_NOT_FOUND", "That size standard wasn't found.", NOT_FOUND_STATUS);

const rethrowNameTaken = (error: unknown): never => {
  if (isUniqueConstraintError(error)) {
    throw new AppError(
      "SIZE_STANDARD_NAME_TAKEN",
      "You already have a size standard with that name.",
      CONFLICT_STATUS,
    );
  }
  throw error;
};

const requireOwnedStandard = async (
  brandId: string,
  standardId: string,
  client: DbClient = prisma,
): Promise<SizeStandardView> => {
  const standard = await sizeStandardRepository.findActiveForBrand(brandId, standardId, client);
  if (!standard) throw sizeStandardNotFound();
  return standard;
};

export const sizeStandardService = {
  async listMine(userId: string): Promise<SizeStandardView[]> {
    const brandId = await requireBrandAccess(userId, BrandPermission.PRODUCTS_VIEW);
    return sizeStandardRepository.listActiveForBrand(brandId);
  },

  async create(
    actor: BrandActor,
    { name, labels }: CreateSizeStandardBody,
  ): Promise<SizeStandardView> {
    const brandId = await requireBrandAccess(actor.userId, BrandPermission.PRODUCTS_EDIT);
    return prisma
      .$transaction(async (tx) => {
        const created = await sizeStandardRepository.create(tx, brandId, name, labels);
        await brandActivityRepository.insert(tx, {
          brandId,
          actor,
          action: BrandActivityAction.SIZE_STANDARD_CREATED,
          target: { type: BRAND_ACTIVITY_TARGET_TYPE.SIZE_STANDARD, id: created.id },
          changes: {
            name: toAddedField(name),
            labels: toAddedField(labels),
          },
        });
        return created;
      })
      .catch(rethrowNameTaken);
  },

  async update(
    actor: BrandActor,
    standardId: string,
    changes: UpdateSizeStandardBody,
  ): Promise<SizeStandardView> {
    const brandId = await requireBrandAccess(actor.userId, BrandPermission.PRODUCTS_EDIT);
    return prisma
      .$transaction(async (tx) => {
        const before = await requireOwnedStandard(brandId, standardId, tx);
        const after = await sizeStandardRepository.update(tx, standardId, changes);
        const recordedChanges = diffTrackedFields(
          toSizeStandardActivityState(before),
          toSizeStandardActivityState(after),
          SIZE_STANDARD_ACTIVITY_FIELDS,
        );
        if (hasChanges(recordedChanges)) {
          await brandActivityRepository.insert(tx, {
            brandId,
            actor,
            action: BrandActivityAction.SIZE_STANDARD_UPDATED,
            target: { type: BRAND_ACTIVITY_TARGET_TYPE.SIZE_STANDARD, id: standardId },
            changes: recordedChanges,
          });
        }
        return after;
      })
      .catch(rethrowNameTaken);
  },

  async archive(actor: BrandActor, standardId: string): Promise<void> {
    const brandId = await requireBrandAccess(actor.userId, BrandPermission.PRODUCTS_EDIT);
    await prisma.$transaction(async (tx) => {
      const { name } = await requireOwnedStandard(brandId, standardId, tx);
      await sizeStandardRepository.archive(tx, standardId);
      await brandActivityRepository.insert(tx, {
        brandId,
        actor,
        action: BrandActivityAction.SIZE_STANDARD_ARCHIVED,
        target: { type: BRAND_ACTIVITY_TARGET_TYPE.SIZE_STANDARD, id: standardId },
        changes: { name: toRemovedField(name) },
      });
    });
  },

  async getOwnedLabelsInStandardOrder(
    brandId: string,
    standardId: string,
    labelIds: string[],
  ): Promise<OwnedSizeStandardLabel[]> {
    const ownedLabels = await sizeStandardRepository.findOwnedLabels(brandId, standardId, labelIds);
    if (ownedLabels.length !== new Set(labelIds).size) throw sizeStandardNotFound();
    return ownedLabels.sort((first, second) => first.sortOrder - second.sortOrder);
  },
};
