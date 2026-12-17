import { BrandPermission } from "#constants/enums/brand-permission.enum.js";
import { requireBrandAccess } from "#lib/brand-guard.utils.js";
import { buildCursorPage } from "#lib/pagination.utils.js";

import { BRAND_ACTIVITY_AREAS, type BrandActivityArea } from "./brand-activity.constants.js";
import { brandActivityRepository } from "./brand-activity.repository.js";
import type {
  BrandActivityFilterOptions,
  BrandActivityListParams,
  BrandActivityPage,
  BrandActor,
} from "./brand-activity.types.js";

export const brandActivityService = {
  async list(actor: BrandActor, params: BrandActivityListParams): Promise<BrandActivityPage> {
    const brandId = await requireBrandAccess(actor, BrandPermission.ACTIVITY_LOG_VIEW);
    const rows = await brandActivityRepository.list(brandId, params);
    const { items: entries, nextCursor } = buildCursorPage(rows, params.limit, ({ id }) => id);
    return { entries, nextCursor };
  },

  async listFilterOptions(actor: BrandActor): Promise<BrandActivityFilterOptions> {
    const brandId = await requireBrandAccess(actor, BrandPermission.ACTIVITY_LOG_VIEW);
    const actors = await brandActivityRepository.listFilterOptions(brandId);
    return { areas: Object.keys(BRAND_ACTIVITY_AREAS) as BrandActivityArea[], actors };
  },
};
