import { prisma } from "#db/prisma.js";

import { lockAccountThenCheckHold } from "./account-erasure.holds.js";
import { ERASURE_STEP_RESULT, type ErasureStepResult } from "./account-privacy.constants.js";

export const erasePersonalExtras = (userId: string): Promise<ErasureStepResult> =>
  prisma.$transaction(async (tx) => {
    const isHeld = await lockAccountThenCheckHold(userId, tx);
    if (isHeld) return ERASURE_STEP_RESULT.WAITING;

    await tx.savedAddress.deleteMany({ where: { userId } });
    await tx.userFitProfile.deleteMany({ where: { userId } });
    await tx.tastePreference.deleteMany({ where: { userId } });
    await tx.savedProduct.deleteMany({ where: { userId } });
    await tx.cart.deleteMany({ where: { userId } });
    await tx.pushSubscription.deleteMany({ where: { userId } });
    await tx.notification.deleteMany({ where: { recipientId: userId } });
    await tx.notificationPreference.deleteMany({ where: { userId } });
    await tx.oAuthIdentity.deleteMany({ where: { userId } });
    await tx.refreshToken.deleteMany({ where: { userId } });
    await tx.userTourProgress.deleteMany({ where: { userId } });
    await tx.chatSettings.deleteMany({ where: { userId } });
    await tx.requestIdempotency.deleteMany({ where: { userId } });
    await tx.user.update({ where: { id: userId }, data: { heightCm: null, showHeight: false } });
    return ERASURE_STEP_RESULT.DONE;
  });
