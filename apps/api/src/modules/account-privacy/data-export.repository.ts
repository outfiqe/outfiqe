import { prisma } from "#db/prisma.js";
import { SupportAuthorKind, SupportVisibility } from "#generated/prisma/enums.js";

import {
  DATA_EXPORT_COLLECTION_LIMIT,
  DATA_EXPORT_CONVERSATION_LIMIT,
  DATA_EXPORT_CONVERSATION_TYPES,
  DATA_EXPORT_MESSAGES_PER_CONVERSATION_LIMIT,
} from "./account-privacy.constants.js";
import { toBlockedSenderCutoffs } from "./account-privacy.utils.js";

const ROWS_TO_DETECT_TRUNCATION = DATA_EXPORT_COLLECTION_LIMIT + 1;

const CONVERSATION_ROWS_TO_DETECT_TRUNCATION = DATA_EXPORT_CONVERSATION_LIMIT + 1;

const ROWS_TO_DETECT_MESSAGE_TRUNCATION = DATA_EXPORT_MESSAGES_PER_CONVERSATION_LIMIT + 1;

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
      builds,
      buildPhotos,
      commissions,
      withdrawals,
      bankAccounts,
      notifications,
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
      prisma.outfitMember.findMany({
        where: { userId },
        orderBy: { joinedAt: "asc" },
        take,
        select: {
          role: true,
          joinedAt: true,
          outfit: { select: { id: true, title: true, createdAt: true } },
        },
      }),
      prisma.outfitPhoto.findMany({
        where: { uploaderId: userId },
        orderBy: oldestFirst,
        take,
        select: { id: true, outfitId: true, imageUrl: true, createdAt: true, removedAt: true },
      }),
      prisma.creatorCommission.findMany({
        where: { creatorId: userId },
        orderBy: oldestFirst,
        take,
        select: {
          id: true,
          amount: true,
          status: true,
          source: true,
          createdAt: true,
          approvedAt: true,
          availableAt: true,
          paidAt: true,
          orderItem: { select: { orderId: true } },
        },
      }),
      prisma.withdrawRequest.findMany({
        where: { creatorId: userId },
        orderBy: oldestFirst,
        take,
        select: {
          id: true,
          amount: true,
          status: true,
          source: true,
          createdAt: true,
          reviewedAt: true,
          paidAt: true,
          bankAccount: { select: { accountNumberLast4: true } },
        },
      }),
      prisma.bankAccount.findMany({
        where: { userId },
        orderBy: oldestFirst,
        take,
        select: {
          accountName: true,
          branchName: true,
          accountNumberLast4: true,
          isVerified: true,
          isDefault: true,
          createdAt: true,
          verifiedAt: true,
          bank: { select: { name: true } },
        },
      }),
      prisma.notification.findMany({
        where: { recipientId: userId },
        orderBy: oldestFirst,
        take,
        select: {
          type: true,
          entityType: true,
          isRead: true,
          readAt: true,
          createdAt: true,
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
      builds,
      buildPhotos,
      commissions,
      withdrawals,
      bankAccounts,
      notifications,
    };
  },

  async listConversations(userId: string) {
    const [blocks, memberships] = await Promise.all([
      prisma.chatBlock.findMany({
        where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
        take: DATA_EXPORT_COLLECTION_LIMIT,
        select: { blockerId: true, blockedId: true, createdAt: true },
      }),
      prisma.conversationParticipant.findMany({
        where: { userId, conversation: { type: { in: DATA_EXPORT_CONVERSATION_TYPES } } },
        orderBy: { joinedAt: "asc" },
        take: CONVERSATION_ROWS_TO_DETECT_TRUNCATION,
        select: {
          joinedAt: true,
          conversation: {
            select: {
              id: true,
              type: true,
              name: true,
              participants: { select: { user: { select: { name: true, handle: true } } } },
            },
          },
        },
      }),
    ]);
    const blockedSenderCutoffs = toBlockedSenderCutoffs(blocks, userId);

    const exportedConversations = [];
    for (const { joinedAt, conversation } of memberships) {
      const { id: conversationId, participants, ...conversationFields } = conversation;
      const messages = await prisma.message.findMany({
        where: {
          conversationId,
          createdAt: { gte: joinedAt },
          NOT: blockedSenderCutoffs.map(({ senderId, blockedAt }) => ({
            senderId,
            createdAt: { gt: blockedAt },
          })),
        },
        orderBy: [oldestFirst, { id: "asc" }],
        take: ROWS_TO_DETECT_MESSAGE_TRUNCATION,
        select: {
          id: true,
          kind: true,
          body: true,
          createdAt: true,
          deletedAt: true,
          outfitId: true,
          systemEvent: true,
          sender: { select: { id: true, name: true, handle: true } },
          attachments: { select: { url: true, mimeType: true } },
        },
      });
      exportedConversations.push({
        id: conversationId,
        ...conversationFields,
        participants: participants.map(({ user }) => user),
        messages,
      });
    }
    return exportedConversations;
  },
};
