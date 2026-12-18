import { BrandPermission } from "#constants/enums/brand-permission.enum.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  BrandActivityAction,
  FulfilmentStatus,
  PaymentStatus,
  PickupStatus,
  TrackingEventCode,
  TrackingEventSource,
} from "#generated/prisma/enums.js";
import { refuseSelfDealing, requireBrandAccess } from "#lib/brand-guard.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { BRAND_ACTIVITY_TARGET_TYPE } from "#modules/brand-activity/brand-activity.constants.js";
import { brandActivityRepository } from "#modules/brand-activity/brand-activity.repository.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";

import { logisticsErrors } from "../logistics.errors.js";
import { TRACKING_SUBJECT_KIND } from "../tracking/tracking.constants.js";
import { logisticsTrackingService } from "../tracking/tracking.service.js";
import { logisticsPickupRepository } from "./pickup.repository.js";
import type { BrandPickupView } from "./pickup.types.js";

const READY_FOR_PICKUP_DEDUPE_PREFIX = "ready-for-pickup";

const requireBrandHubPickup = async (fulfilmentGroupId: string, brandId: string) => {
  const pickup = await logisticsPickupRepository.findBrandHubPickup(fulfilmentGroupId, brandId);
  if (!pickup?.pickupStatus || !pickup.pickupCode) {
    throw logisticsErrors.pickupNotFound();
  }
  return { ...pickup, pickupStatus: pickup.pickupStatus, pickupCode: pickup.pickupCode };
};

const assertOrderCanBeCollected = ({
  status,
  order,
}: Awaited<ReturnType<typeof requireBrandHubPickup>>): void => {
  if (status === FulfilmentStatus.CANCELLED) {
    throw new AppError(
      "PICKUP_CANCELLED",
      "This order was cancelled, so there's nothing to collect.",
      HTTP_STATUS.CONFLICT,
    );
  }
  if (order.paymentStatus === PaymentStatus.INITIATED) {
    throw new AppError(
      "ORDER_NOT_PAID_YET",
      "This order hasn't been paid for yet, so it can't be collected.",
      HTTP_STATUS.CONFLICT,
    );
  }
};

const toBrandPickupView = (pickup: Awaited<ReturnType<typeof requireBrandHubPickup>>) => ({
  fulfilmentGroupId: pickup.id,
  pickupStatus: pickup.pickupStatus,
  pickupCode: pickup.pickupCode,
  readyForPickupAt: pickup.readyForPickupAt?.toISOString() ?? null,
});

export const logisticsPickupService = {
  async markReadyForPickup(actor: BrandActor, fulfilmentGroupId: string): Promise<BrandPickupView> {
    const brandId = await requireBrandAccess(actor, BrandPermission.ORDERS_HANDLE);
    const pickup = await requireBrandHubPickup(fulfilmentGroupId, brandId);
    if (pickup.order.userId === actor.userId) return refuseSelfDealing(actor, brandId);
    assertOrderCanBeCollected(pickup);
    if (pickup.pickupStatus === PickupStatus.READY_FOR_PICKUP) return toBrandPickupView(pickup);
    if (pickup.pickupStatus !== PickupStatus.AWAITING_BRAND) {
      throw new AppError(
        "PICKUP_ALREADY_MOVED_ON",
        "This order has already left your hands.",
        HTTP_STATUS.CONFLICT,
      );
    }

    const outcome = await prisma.$transaction(async (tx) => {
      const recorded = await logisticsTrackingService.recordEventInTransaction(tx, {
        subject: { kind: TRACKING_SUBJECT_KIND.PICKUP, fulfilmentGroupId },
        code: TrackingEventCode.READY_FOR_PICKUP,
        source: TrackingEventSource.BRAND,
        actorUserId: actor.userId,
        dedupeKey: `${READY_FOR_PICKUP_DEDUPE_PREFIX}:${fulfilmentGroupId}`,
        occurredAt: new Date(),
      });
      if (!recorded.wasDuplicate) {
        await brandActivityRepository.insert(tx, {
          brandId,
          actor,
          action: BrandActivityAction.ORDER_MARKED_READY_FOR_PICKUP,
          target: { type: BRAND_ACTIVITY_TARGET_TYPE.FULFILMENT_GROUP, id: fulfilmentGroupId },
          changes: {
            pickupStatus: { from: pickup.pickupStatus, to: PickupStatus.READY_FOR_PICKUP },
          },
        });
      }
      return recorded;
    });
    await logisticsTrackingService.announceStageChange(outcome);
    return toBrandPickupView(await requireBrandHubPickup(fulfilmentGroupId, brandId));
  },
};
