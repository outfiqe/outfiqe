import { BAG_TAG_CODE_LENGTH, normalizeTypedCode, PICKUP_CODE_LENGTH } from "@outfiqe/utils";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import { AppError } from "#middlewares/error-handler.js";

import { logisticsBagTagRepository } from "../bag-tags/bag-tag.repository.js";

export const codeNotRecognisedError = () =>
  new AppError(
    "CODE_NOT_RECOGNISED",
    "That isn't a bag sticker or pickup code we know. Check the code and try again.",
    HTTP_STATUS.NOT_FOUND,
  );

const stickerNotOnABagError = () =>
  new AppError(
    "STICKER_NOT_ON_A_BAG",
    "This sticker isn't on any bag yet. Scan the pickup code on the bag first, then this sticker.",
    HTTP_STATUS.NOT_FOUND,
  );

export const requireBagOfHub = (bag: { hubId: string | null }, hubId: string): void => {
  if (bag.hubId !== hubId) {
    throw new AppError(
      "PICKUP_FOR_ANOTHER_HUB",
      "This bag belongs to a different hub.",
      HTTP_STATUS.CONFLICT,
    );
  }
};

export const resolveScannedBag = async (
  scannedCode: string,
): Promise<Prisma.OrderFulfilmentGroupWhereUniqueInput | null> => {
  const code = normalizeTypedCode(scannedCode);
  if (code.length === PICKUP_CODE_LENGTH) return { pickupCode: code };
  if (code.length !== BAG_TAG_CODE_LENGTH) return null;

  const bagTag = await logisticsBagTagRepository.findBagTagByCode(prisma, code);
  if (!bagTag) return null;
  if (bagTag.fulfilmentGroupId === null) throw stickerNotOnABagError();
  return { id: bagTag.fulfilmentGroupId };
};
