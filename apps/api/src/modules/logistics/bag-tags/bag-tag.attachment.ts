import { HTTP_STATUS } from "#constants/http.constants.js";
import type { Prisma } from "#generated/prisma/client.js";
import { uniqueConstraintTargetIncludes } from "#lib/prisma.utils.js";
import { AppError } from "#middlewares/error-handler.js";

import { logisticsBagTagRepository } from "./bag-tag.repository.js";

const BAG_TAG_GROUP_COLUMN_NAME = "fulfilment_group_id";

type TransactionClient = Prisma.TransactionClient;

const bagTagAlreadyUsedError = () =>
  new AppError(
    "BAG_TAG_ALREADY_USED",
    "This sticker is already on another bag. Use a new sticker.",
    HTTP_STATUS.CONFLICT,
  );

export const bagHasOtherStickerError = () =>
  new AppError(
    "BAG_HAS_OTHER_STICKER",
    "This bag already has a different sticker on it. Scan that sticker instead.",
    HTTP_STATUS.CONFLICT,
  );

export const toBagStickerError = (error: unknown): unknown =>
  uniqueConstraintTargetIncludes(error, BAG_TAG_GROUP_COLUMN_NAME)
    ? bagHasOtherStickerError()
    : error;

const requireBagTagForHub = async (tx: TransactionClient, bagTagCode: string, hubId: string) => {
  const bagTag = await logisticsBagTagRepository.findBagTagByCode(tx, bagTagCode);
  if (!bagTag) {
    throw new AppError("BAG_TAG_NOT_FOUND", "We don't know this sticker.", HTTP_STATUS.NOT_FOUND);
  }
  if (bagTag.batch.hubId !== hubId) {
    throw new AppError(
      "BAG_TAG_WRONG_HUB",
      "This sticker belongs to a different hub.",
      HTTP_STATUS.CONFLICT,
    );
  }
  return bagTag;
};

export const attachStickerToBag = async (
  tx: TransactionClient,
  {
    bagTagCode,
    fulfilmentGroupId,
    hubId,
    attachedAt,
  }: { bagTagCode: string; fulfilmentGroupId: string; hubId: string; attachedAt: Date },
): Promise<void> => {
  const bagTag = await requireBagTagForHub(tx, bagTagCode, hubId);
  if (bagTag.fulfilmentGroupId === fulfilmentGroupId) return;
  if (bagTag.fulfilmentGroupId !== null) throw bagTagAlreadyUsedError();

  const isAttached = await logisticsBagTagRepository.attachBagTag(tx, {
    bagTagId: bagTag.id,
    fulfilmentGroupId,
    attachedAt,
  });
  if (isAttached) return;

  const takenBagTag = await logisticsBagTagRepository.findBagTagByCode(tx, bagTagCode);
  if (takenBagTag?.fulfilmentGroupId !== fulfilmentGroupId) throw bagTagAlreadyUsedError();
};
