import { prisma } from "#db/prisma.js";

import { retireImageAssets } from "./account-erasure.assets.js";
import { lockAccountThenCheckHold } from "./account-erasure.holds.js";
import {
  ERASED_ACCOUNT_NAME,
  ERASED_EMAIL_DOMAIN,
  ERASED_HANDLE_PREFIX,
  ERASURE_STEP_RESULT,
  type ErasureStepResult,
} from "./account-privacy.constants.js";

type IdentityTarget = { userId: string; closureRequestId: string };

const buildErasedAccountKey = (userId: string): string => userId.replaceAll("-", "");

export const buildErasedEmail = (userId: string): string =>
  `${ERASED_HANDLE_PREFIX}${buildErasedAccountKey(userId)}@${ERASED_EMAIL_DOMAIN}`;

export const buildErasedHandle = (userId: string): string =>
  `${ERASED_HANDLE_PREFIX}${buildErasedAccountKey(userId)}`;

export const anonymiseAccountIdentity = ({
  userId,
  closureRequestId,
}: IdentityTarget): Promise<ErasureStepResult> =>
  prisma.$transaction(async (tx) => {
    const isHeld = await lockAccountThenCheckHold(userId, tx);
    if (isHeld) return ERASURE_STEP_RESULT.WAITING;

    const user = await tx.user.findUniqueOrThrow({
      where: { id: userId },
      select: { name: true, email: true, phone: true, avatarUrl: true, avatarImageAssetId: true },
    });
    const erasedEmail = buildErasedEmail(userId);
    const isAlreadyAnonymised = user.email === erasedEmail;
    const existingRecord = await tx.closedAccountIdentity.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!existingRecord) {
      if (isAlreadyAnonymised) {
        throw new Error("The account was anonymised before its identity record was stored");
      }
      await tx.closedAccountIdentity.create({
        data: {
          userId,
          closureRequestId,
          name: user.name,
          email: user.email,
          phone: user.phone,
        },
      });
    }

    await tx.user.update({
      where: { id: userId },
      data: {
        name: ERASED_ACCOUNT_NAME,
        email: erasedEmail,
        handle: buildErasedHandle(userId),
        phone: null,
        passwordHash: null,
        emailVerified: false,
        lastSeenAt: null,
        avatarUrl: null,
        avatarImageAssetId: null,
      },
    });
    await retireImageAssets(tx, {
      closureRequestId,
      assetIds: user.avatarImageAssetId ? [user.avatarImageAssetId] : [],
      publicUrls: user.avatarUrl ? [user.avatarUrl] : [],
    });
    return ERASURE_STEP_RESULT.DONE;
  });
