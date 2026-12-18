import { env } from "#config/env.config.js";
import { BrandPermission } from "#constants/enums/brand-permission.enum.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { brandCancellationRequestedInternalTemplate } from "#email-templates/order.templates.js";
import { DomainEvents, eventBus } from "#events/event-bus.js";
import { BrandActivityAction, FulfilmentMode } from "#generated/prisma/enums.js";
import { refuseSelfDealing, requireBrandAccess } from "#lib/brand-guard.utils.js";
import { sendEmail } from "#lib/email.utils.js";
import { buildCursorPage } from "#lib/pagination.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { BRAND_ACTIVITY_TARGET_TYPE } from "#modules/brand-activity/brand-activity.constants.js";
import { brandActivityRepository } from "#modules/brand-activity/brand-activity.repository.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";

import { FULFILMENT_ADVANCE_FROM } from "../order.constants.js";
import { orderErrors } from "../order.errors.js";
import type {
  AdvanceBrandFulfilmentGroupBody,
  ListBrandFulfilmentGroupsQuery,
} from "../order.schemas.js";
import type {
  BrandFulfilmentGroupDetailView,
  BrandFulfilmentGroupSummaryView,
} from "../order.types.js";
import { deriveOrderFulfilment } from "../order.utils.js";
import { orderFulfilmentGroupRepository } from "./fulfilment-group.repository.js";
import {
  toBrandFulfilmentGroupDetailView,
  toBrandFulfilmentGroupSummaryView,
} from "./fulfilment-group.utils.js";

const recalculateOrderRollup = (orderId: string) =>
  prisma.$transaction(async (tx) => {
    const groupStatuses = await orderFulfilmentGroupRepository.listFulfilmentGroupStatuses(
      tx,
      orderId,
    );
    const rollup = deriveOrderFulfilment(groupStatuses);
    await orderFulfilmentGroupRepository.setOrderFulfilmentRollup(tx, orderId, rollup);
    return rollup.fulfilmentStatus;
  });

export const orderFulfilmentGroupService = {
  async listBrandFulfilmentGroups(
    actor: BrandActor,
    { status, search, cursor, limit }: ListBrandFulfilmentGroupsQuery,
  ): Promise<{ items: BrandFulfilmentGroupSummaryView[]; nextCursor: string | null }> {
    const brandId = await requireBrandAccess(actor, BrandPermission.ORDERS_VIEW);
    const rows = await orderFulfilmentGroupRepository.listFulfilmentGroupsForBrand(brandId, {
      status,
      search,
      cursor,
      limit,
    });

    const { items: pagedRows, nextCursor } = buildCursorPage(rows, limit, (row) => row.id);
    return { items: pagedRows.map(toBrandFulfilmentGroupSummaryView), nextCursor };
  },

  async getBrandFulfilmentGroup(
    actor: BrandActor,
    groupId: string,
  ): Promise<BrandFulfilmentGroupDetailView> {
    const brandId = await requireBrandAccess(actor, BrandPermission.ORDERS_VIEW);
    const group = await orderFulfilmentGroupRepository.findFulfilmentGroupForBrand(
      groupId,
      brandId,
    );
    if (!group) throw orderErrors.notFound();
    return toBrandFulfilmentGroupDetailView(group);
  },

  async advanceBrandFulfilmentGroup(
    actor: BrandActor,
    groupId: string,
    { status, carrier, trackingNumber }: AdvanceBrandFulfilmentGroupBody,
  ): Promise<BrandFulfilmentGroupDetailView> {
    const brandId = await requireBrandAccess(actor, BrandPermission.ORDERS_HANDLE);
    const { existing, advanced } = await prisma.$transaction(async (tx) => {
      const found = await orderFulfilmentGroupRepository.findFulfilmentGroupStatusForBrand(
        groupId,
        brandId,
        tx,
      );
      if (!found) throw orderErrors.notFound();
      if (found.order.userId === actor.userId) return refuseSelfDealing(actor, brandId);
      if (found.fulfilmentMode === FulfilmentMode.OUTFIQE_LOGISTICS) {
        throw new AppError(
          "DELIVERED_BY_OUTFIQE",
          "Outfiqe delivers this order. Mark it ready for pickup instead.",
          HTTP_STATUS.CONFLICT,
        );
      }

      const fromStatuses = FULFILMENT_ADVANCE_FROM[status] ?? [];
      const advancedGroup = await orderFulfilmentGroupRepository.advanceFulfilmentGroup(
        tx,
        groupId,
        brandId,
        fromStatuses,
        status,
        { carrier, trackingNumber, at: new Date() },
      );
      if (!advancedGroup) {
        throw new AppError(
          "INVALID_TRANSITION",
          "This shipment can't move to that status from where it is.",
          HTTP_STATUS.CONFLICT,
        );
      }
      await brandActivityRepository.insert(tx, {
        brandId,
        actor,
        action: BrandActivityAction.ORDER_ADVANCED,
        target: { type: BRAND_ACTIVITY_TARGET_TYPE.FULFILMENT_GROUP, id: groupId },
        changes: { status: { from: found.status, to: status } },
      });
      return { existing: found, advanced: advancedGroup };
    });

    const rollupStatusBefore = existing.order.fulfilmentStatus;
    const rollupStatusAfter = await recalculateOrderRollup(advanced.orderId);

    if (rollupStatusAfter !== rollupStatusBefore) {
      await eventBus.publish(DomainEvents.ORDER_STATUS_CHANGED, {
        orderId: advanced.orderId,
        userId: existing.order.userId,
        status: rollupStatusAfter,
      });
    }

    const updatedGroup = await orderFulfilmentGroupRepository.findFulfilmentGroupForBrand(
      groupId,
      brandId,
    );
    if (!updatedGroup) throw orderErrors.notFound();
    return toBrandFulfilmentGroupDetailView(updatedGroup);
  },

  async requestBrandFulfilmentGroupCancellation(
    actor: BrandActor,
    groupId: string,
    reason: string,
  ): Promise<void> {
    const brandId = await requireBrandAccess(actor, BrandPermission.ORDERS_HANDLE);
    const existing = await prisma.$transaction(async (tx) => {
      const found = await orderFulfilmentGroupRepository.findFulfilmentGroupStatusForBrand(
        groupId,
        brandId,
        tx,
      );
      if (!found) throw orderErrors.notFound();
      if (found.order.userId === actor.userId) return refuseSelfDealing(actor, brandId);

      const flagged = await orderFulfilmentGroupRepository.flagFulfilmentGroupCancellationRequest(
        tx,
        groupId,
        brandId,
        reason,
        new Date(),
      );
      if (!flagged) {
        throw new AppError(
          "INVALID_STATE",
          "This shipment already has a cancellation request, or is already cancelled.",
          HTTP_STATUS.CONFLICT,
        );
      }
      await brandActivityRepository.insert(tx, {
        brandId,
        actor,
        action: BrandActivityAction.ORDER_CANCELLATION_REQUESTED,
        target: { type: BRAND_ACTIVITY_TARGET_TYPE.FULFILMENT_GROUP, id: groupId },
        changes: { cancellationRequested: { from: false, to: true } },
      });
      return found;
    });

    const { subject, html } = brandCancellationRequestedInternalTemplate({
      orderId: existing.order.id,
      brandName: existing.brand.name,
      reason,
      reviewUrl: `${env.ADMIN_URL}/orders/unavailable-items`,
    });
    void sendEmail({
      to: env.OPS_NOTIFICATION_EMAIL,
      subject,
      body: `${existing.brand.name} asked to cancel its shipment on order ${existing.order.id}: ${reason}`,
      html,
    });
  },
};
