import { prisma } from "#db/prisma.js";

export const erasePersonalExtras = async (userId: string): Promise<void> => {
  await prisma.$transaction([
    prisma.savedAddress.deleteMany({ where: { userId } }),
    prisma.userFitProfile.deleteMany({ where: { userId } }),
    prisma.tastePreference.deleteMany({ where: { userId } }),
    prisma.savedProduct.deleteMany({ where: { userId } }),
    prisma.cart.deleteMany({ where: { userId } }),
    prisma.pushSubscription.deleteMany({ where: { userId } }),
    prisma.notification.deleteMany({ where: { recipientId: userId } }),
    prisma.notificationPreference.deleteMany({ where: { userId } }),
    prisma.oAuthIdentity.deleteMany({ where: { userId } }),
    prisma.refreshToken.deleteMany({ where: { userId } }),
    prisma.userTourProgress.deleteMany({ where: { userId } }),
    prisma.chatSettings.deleteMany({ where: { userId } }),
    prisma.requestIdempotency.deleteMany({ where: { userId } }),
    prisma.user.update({ where: { id: userId }, data: { heightCm: null, showHeight: false } }),
  ]);
};
