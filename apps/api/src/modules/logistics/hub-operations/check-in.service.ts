import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import { PickupStatus, TrackingEventCode, TrackingEventSource } from "#generated/prisma/enums.js";
import { withIdempotency } from "#lib/idempotency.utils.js";
import { AppError } from "#middlewares/error-handler.js";

import {
  attachStickerToBag,
  bagHasOtherStickerError,
  toBagStickerError,
} from "../bag-tags/bag-tag.attachment.js";
import { TRACKING_SUBJECT_KIND } from "../tracking/tracking.constants.js";
import { logisticsTrackingService } from "../tracking/tracking.service.js";
import {
  logisticsHubOperationRepository,
  type PickupForCheckIn,
} from "./hub-operation.repository.js";
import type { CheckInPickupBody } from "./hub-operation.schemas.js";
import type { PickupCheckInView, PickupShelfView } from "./hub-operation.types.js";
import { codeNotRecognisedError, requireBagOfHub, resolveScannedBag } from "./scanned-bag.js";
import { logisticsShelfSpotService } from "./shelf-spot.service.js";

const CHECK_IN_IDEMPOTENCY_ENDPOINT = "logistics:hub-check-in";
const CHECK_IN_DEDUPE_PREFIX = "hub-check-in";
const COUNT_MISMATCH_DEDUPE_PREFIX = "hub-count-mismatch";
const BAG_TAGGED_DEDUPE_PREFIX = "bag-tagged";
const NO_UNITS = 0;

type TransactionClient = Prisma.TransactionClient;

const bagNeedsStickerError = () =>
  new AppError(
    "BAG_NEEDS_STICKER",
    "Stick a new sticker on this bag and scan it to check the bag in.",
    HTTP_STATUS.CONFLICT,
  );

const findPickupByScannedCode = async (scannedCode: string): Promise<PickupForCheckIn | null> => {
  const scannedBag = await resolveScannedBag(scannedCode);
  return scannedBag ? logisticsHubOperationRepository.findPickupForCheckIn(scannedBag) : null;
};

const resolveBagSticker = (pickup: PickupForCheckIn, scannedSticker: string | undefined) => {
  const currentSticker = pickup.bagTag?.code;
  if (currentSticker === undefined) {
    if (scannedSticker === undefined) throw bagNeedsStickerError();
    return { bagTagCode: scannedSticker, stickerToAttach: scannedSticker };
  }
  if (scannedSticker !== undefined && scannedSticker !== currentSticker) {
    throw bagHasOtherStickerError();
  }
  return { bagTagCode: currentSticker, stickerToAttach: null };
};

const countExpectedUnits = ({ items }: PickupForCheckIn) =>
  items.reduce((sum, { qty, refundedQty }) => sum + qty - refundedQty, NO_UNITS);

const toCheckInView = (
  pickup: PickupForCheckIn,
  {
    bagTagCode,
    countedUnits,
    pickupStatus,
    shelf,
  }: {
    bagTagCode: string;
    countedUnits: number;
    pickupStatus: PickupStatus | null;
    shelf: PickupShelfView;
  },
): PickupCheckInView => {
  const expectedUnits = countExpectedUnits(pickup);
  return {
    fulfilmentGroupId: pickup.id,
    orderId: pickup.orderId,
    brandName: pickup.brand.name,
    bagTagCode,
    pickupStatus,
    expectedUnits,
    countedUnits,
    hasCountMismatch: countedUnits !== expectedUnits,
    shelf,
  };
};

const toPickupSubject = (fulfilmentGroupId: string) =>
  ({ kind: TRACKING_SUBJECT_KIND.PICKUP, fulfilmentGroupId }) as const;

const attachStickerAtHub = async (
  tx: TransactionClient,
  {
    staffUserId,
    hubId,
    fulfilmentGroupId,
    bagTagCode,
    occurredAt,
  }: {
    staffUserId: string;
    hubId: string;
    fulfilmentGroupId: string;
    bagTagCode: string;
    occurredAt: Date;
  },
): Promise<void> => {
  await attachStickerToBag(tx, { bagTagCode, fulfilmentGroupId, hubId, attachedAt: occurredAt });
  await logisticsTrackingService.recordEventInTransaction(tx, {
    subject: toPickupSubject(fulfilmentGroupId),
    code: TrackingEventCode.BAG_TAGGED,
    source: TrackingEventSource.HUB,
    actorUserId: staffUserId,
    dedupeKey: `${BAG_TAGGED_DEDUPE_PREFIX}:${fulfilmentGroupId}`,
    occurredAt,
    note: `Bag sticker ${bagTagCode}`,
  });
};

const runCheckInTransaction = async <T>(
  work: (tx: TransactionClient) => Promise<T>,
): Promise<T> => {
  try {
    return await prisma.$transaction(work);
  } catch (error) {
    throw toBagStickerError(error);
  }
};

const checkInOnce = async (
  staffUserId: string,
  { hubId, code, countedUnits, bagTagCode: scannedSticker }: CheckInPickupBody,
): Promise<PickupCheckInView> => {
  const pickup = await findPickupByScannedCode(code);
  if (!pickup) throw codeNotRecognisedError();
  requireBagOfHub(pickup, hubId);
  const isAlreadyCheckedIn = pickup.pickupStatus === PickupStatus.AT_HUB;
  if (!isAlreadyCheckedIn && pickup.pickupStatus !== PickupStatus.PICKED_UP) {
    throw new AppError(
      "PICKUP_NOT_ON_ITS_WAY",
      "This bag hasn't been collected by a rider, so it can't be checked in.",
      HTTP_STATUS.CONFLICT,
    );
  }

  const { bagTagCode, stickerToAttach } = resolveBagSticker(pickup, scannedSticker);
  const occurredAt = new Date();
  const sticker =
    stickerToAttach === null
      ? null
      : {
          staffUserId,
          hubId,
          fulfilmentGroupId: pickup.id,
          bagTagCode: stickerToAttach,
          occurredAt,
        };

  const shelfAssignment = { hubId, orderId: pickup.orderId, fulfilmentGroupId: pickup.id };

  if (isAlreadyCheckedIn) {
    const shelf = await runCheckInTransaction(async (tx) => {
      if (sticker) await attachStickerAtHub(tx, sticker);
      return logisticsShelfSpotService.assignShelfSpotInTransaction(tx, shelfAssignment);
    });
    return toCheckInView(pickup, {
      bagTagCode,
      countedUnits,
      pickupStatus: pickup.pickupStatus,
      shelf,
    });
  }

  const hasCountMismatch = countedUnits !== countExpectedUnits(pickup);
  const subject = toPickupSubject(pickup.id);
  const { outcome, shelf } = await runCheckInTransaction(async (tx) => {
    if (sticker) await attachStickerAtHub(tx, sticker);
    const checkInOutcome = await logisticsTrackingService.recordEventInTransaction(tx, {
      subject,
      code: TrackingEventCode.AT_HUB,
      source: TrackingEventSource.HUB,
      actorUserId: staffUserId,
      dedupeKey: `${CHECK_IN_DEDUPE_PREFIX}:${pickup.id}`,
      occurredAt,
    });
    if (hasCountMismatch) {
      await logisticsTrackingService.recordEventInTransaction(tx, {
        subject,
        code: TrackingEventCode.COUNT_MISMATCH,
        source: TrackingEventSource.HUB,
        actorUserId: staffUserId,
        dedupeKey: `${COUNT_MISMATCH_DEDUPE_PREFIX}:${pickup.id}`,
        occurredAt,
        note: `Counted ${countedUnits} of ${countExpectedUnits(pickup)} units at check-in.`,
      });
    }
    return {
      outcome: checkInOutcome,
      shelf: await logisticsShelfSpotService.assignShelfSpotInTransaction(tx, shelfAssignment),
    };
  });
  await logisticsTrackingService.announceStageChange(outcome);

  return toCheckInView(pickup, {
    bagTagCode,
    countedUnits,
    pickupStatus: outcome.appliedToStatus ? PickupStatus.AT_HUB : pickup.pickupStatus,
    shelf,
  });
};

export const logisticsCheckInService = {
  checkInPickup(
    staffUserId: string,
    body: CheckInPickupBody,
    idempotencyKey: string,
  ): Promise<PickupCheckInView> {
    return withIdempotency(
      staffUserId,
      CHECK_IN_IDEMPOTENCY_ENDPOINT,
      idempotencyKey,
      () => checkInOnce(staffUserId, body),
      body,
    );
  },
};
