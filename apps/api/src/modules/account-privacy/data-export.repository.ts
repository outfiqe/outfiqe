import { prisma } from "#db/prisma.js";
import { SupportAuthorKind, SupportVisibility } from "#generated/prisma/enums.js";

import { DATA_EXPORT_COLLECTION_LIMIT } from "./account-privacy.constants.js";

const ROWS_TO_DETECT_TRUNCATION = DATA_EXPORT_COLLECTION_LIMIT + 1;

const oldestFirst = { createdAt: "asc" } as const;

export const dataExportRepository = {
  findProfile(userId: string) {
    return prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        handle: true,
        phone: true,
        avatarUrl: true,
        role: true,
        isCreator: true,
        creatorStatus: true,
        heightCm: true,
        showHeight: true,
        hideFromLeaderboards: true,
        emailVerified: true,
        createdAt: true,
        fitProfile: { select: { heightCm: true, weightKg: true } },
        tastePreference: { select: { categorySlugs: true } },
        oauthIdentities: {
          select: { provider: true, emailAtLinkTime: true, createdAt: true, revokedAt: true },
        },
        notificationPreferences: {
          select: { type: true, enabled: true, pushEnabled: true },
        },
      },
    });
  },

  async listCollections(userId: string) {
    const take = ROWS_TO_DETECT_TRUNCATION;
    const [
      addresses,
      orders,
      reviews,
      looks,
      lookComments,
      buildComments,
      follows,
      savedProducts,
      savedLooks,
      savedBuilds,
      supportTickets,
      policyAcceptances,
      closureRequests,
    ] = await Promise.all([
      prisma.savedAddress.findMany({
        where: { userId },
        orderBy: oldestFirst,
        take,
        select: {
          label: true,
          fullName: true,
          phone: true,
          address: true,
          city: true,
          landmark: true,
          isDefault: true,
          createdAt: true,
        },
      }),
      prisma.order.findMany({
        where: { userId },
        orderBy: oldestFirst,
        take,
        select: {
          id: true,
          createdAt: true,
          deliveredAt: true,
          fulfilmentStatus: true,
          paymentMethod: true,
          paymentStatus: true,
          currency: true,
          subtotal: true,
          brandDiscountTotal: true,
          platformDiscountTotal: true,
          deliveryFee: true,
          codFee: true,
          total: true,
          refundedAmount: true,
          fullName: true,
          phone: true,
          address: true,
          city: true,
          landmark: true,
          items: {
            select: {
              qty: true,
              unitPrice: true,
              size: { select: { label: true } },
              product: { select: { name: true } },
            },
          },
        },
      }),
      prisma.productReview.findMany({
        where: { userId },
        orderBy: oldestFirst,
        take,
        select: {
          rating: true,
          title: true,
          body: true,
          createdAt: true,
          deletedAt: true,
          product: { select: { name: true } },
          images: { select: { url: true } },
        },
      }),
      prisma.creatorLook.findMany({
        where: { creatorId: userId },
        orderBy: oldestFirst,
        take,
        select: {
          id: true,
          caption: true,
          imageUrl: true,
          createdAt: true,
          deletedAt: true,
          images: { select: { url: true } },
        },
      }),
      prisma.creatorLookComment.findMany({
        where: { userId },
        orderBy: oldestFirst,
        take,
        select: { creatorLookId: true, body: true, createdAt: true, deletedAt: true },
      }),
      prisma.outfitComment.findMany({
        where: { userId },
        orderBy: oldestFirst,
        take,
        select: { outfitId: true, body: true, createdAt: true, deletedAt: true },
      }),
      prisma.follow.findMany({
        where: { followerId: userId },
        orderBy: oldestFirst,
        take,
        select: { followingType: true, followingId: true, createdAt: true },
      }),
      prisma.savedProduct.findMany({
        where: { userId },
        orderBy: oldestFirst,
        take,
        select: { productId: true, createdAt: true, product: { select: { name: true } } },
      }),
      prisma.creatorLookSave.findMany({
        where: { userId },
        orderBy: oldestFirst,
        take,
        select: { creatorLookId: true, createdAt: true },
      }),
      prisma.outfitSave.findMany({
        where: { userId },
        orderBy: oldestFirst,
        take,
        select: { outfitId: true, createdAt: true },
      }),
      prisma.supportTicket.findMany({
        where: { requesterUserId: userId },
        orderBy: oldestFirst,
        take,
        select: {
          ticketNumber: true,
          category: true,
          subject: true,
          status: true,
          createdAt: true,
          messages: {
            where: {
              authorUserId: userId,
              authorKind: SupportAuthorKind.REQUESTER,
              visibility: SupportVisibility.PUBLIC,
            },
            orderBy: oldestFirst,
            take: DATA_EXPORT_COLLECTION_LIMIT,
            select: { body: true, attachmentUrls: true, createdAt: true },
          },
        },
      }),
      prisma.policyAcceptance.findMany({
        where: { userId },
        orderBy: { acceptedAt: "asc" },
        take,
        select: {
          acceptedAt: true,
          source: true,
          brandId: true,
          signatoryName: true,
          signatoryRole: true,
          ipAddress: true,
          userAgent: true,
          policyVersion: {
            select: { documentType: true, versionNumber: true, title: true },
          },
        },
      }),
      prisma.accountClosureRequest.findMany({
        where: { userId },
        orderBy: { requestedAt: "asc" },
        take,
        select: {
          status: true,
          source: true,
          reason: true,
          requestedAt: true,
          resolvedAt: true,
          reopenedAt: true,
        },
      }),
    ]);

    return {
      addresses,
      orders,
      reviews,
      looks,
      lookComments,
      buildComments,
      follows,
      savedProducts,
      savedLooks,
      savedBuilds,
      supportTickets,
      policyAcceptances,
      closureRequests,
    };
  },
};
