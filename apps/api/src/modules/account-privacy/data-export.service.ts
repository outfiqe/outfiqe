import { formatReference } from "#modules/support/support.constants.js";

import {
  DATA_EXPORT_COLLECTION_LIMIT,
  DATA_EXPORT_CONVERSATION_LIMIT,
  DATA_EXPORT_MESSAGES_PER_CONVERSATION_LIMIT,
} from "./account-privacy.constants.js";
import { createCollectionCapper, toExportedChatMessage } from "./account-privacy.utils.js";
import { dataExportRepository } from "./data-export.repository.js";

export const dataExportService = {
  async build(userId: string) {
    const [account, collections, conversations] = await Promise.all([
      dataExportRepository.findProfile(userId),
      dataExportRepository.listCollections(userId),
      dataExportRepository.listConversations(userId),
    ]);
    const { fitProfile, tastePreference, oauthIdentities, notificationPreferences, ...profile } =
      account;
    const { capCollection, truncatedCollections } = createCollectionCapper();

    const exportedConversations = capCollection(
      "conversations",
      conversations,
      DATA_EXPORT_CONVERSATION_LIMIT,
    ).map(({ id, messages, ...conversation }) => ({
      id,
      ...conversation,
      messages: capCollection(
        `conversationMessages:${id}`,
        messages,
        DATA_EXPORT_MESSAGES_PER_CONVERSATION_LIMIT,
      ).map((message) => toExportedChatMessage(message, userId)),
    }));

    return {
      exportedAt: new Date().toISOString(),
      collectionLimit: DATA_EXPORT_COLLECTION_LIMIT,
      truncatedCollections: truncatedCollections,
      profile,
      measurements: fitProfile,
      stylePreferences: tastePreference,
      connectedAccounts: oauthIdentities,
      notificationPreferences,
      addresses: capCollection("addresses", collections.addresses),
      orders: capCollection("orders", collections.orders),
      reviews: capCollection("reviews", collections.reviews),
      looks: capCollection("looks", collections.looks),
      lookComments: capCollection("lookComments", collections.lookComments),
      buildComments: capCollection("buildComments", collections.buildComments),
      follows: capCollection("follows", collections.follows),
      savedProducts: capCollection("savedProducts", collections.savedProducts),
      savedLooks: capCollection("savedLooks", collections.savedLooks),
      savedBuilds: capCollection("savedBuilds", collections.savedBuilds),
      supportTickets: capCollection("supportTickets", collections.supportTickets).map(
        ({ ticketNumber, ...ticket }) => ({
          reference: formatReference(ticketNumber),
          ...ticket,
        }),
      ),
      policyAcceptances: capCollection("policyAcceptances", collections.policyAcceptances),
      closureRequests: capCollection("closureRequests", collections.closureRequests),
      builds: capCollection("builds", collections.builds).map(({ outfit, ...membership }) => ({
        ...membership,
        build: outfit,
      })),
      buildPhotos: capCollection("buildPhotos", collections.buildPhotos),
      commissions: capCollection("commissions", collections.commissions).map(
        ({ orderItem, ...commission }) => ({ ...commission, orderId: orderItem.orderId }),
      ),
      withdrawals: capCollection("withdrawals", collections.withdrawals).map(
        ({ bankAccount, ...withdrawal }) => ({
          ...withdrawal,
          bankAccountLast4: bankAccount?.accountNumberLast4 ?? null,
        }),
      ),
      bankAccounts: capCollection("bankAccounts", collections.bankAccounts).map(
        ({ bank, ...bankAccount }) => ({ ...bankAccount, bankName: bank.name }),
      ),
      notifications: capCollection("notifications", collections.notifications),
      conversations: exportedConversations,
    };
  },
};
