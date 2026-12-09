import { prisma } from "#db/prisma.js";

import { ERASED_COMMENT_PLACEHOLDER } from "./account-privacy.constants.js";

export const eraseComments = async (userId: string): Promise<void> => {
  const erasedAt = new Date();
  const placeholder = { body: ERASED_COMMENT_PLACEHOLDER, erasedAt };
  await prisma.$transaction([
    prisma.creatorLookComment.updateMany({
      where: { userId, erasedAt: null },
      data: placeholder,
    }),
    prisma.outfitComment.updateMany({ where: { userId, erasedAt: null }, data: placeholder }),
  ]);
};
