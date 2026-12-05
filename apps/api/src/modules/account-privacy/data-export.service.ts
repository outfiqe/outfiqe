import { formatReference } from "#modules/support/support.constants.js";

import { DATA_EXPORT_COLLECTION_LIMIT } from "./account-privacy.constants.js";
import { createCollectionCapper } from "./account-privacy.utils.js";
import { dataExportRepository } from "./data-export.repository.js";

export const dataExportService = {
  async build(userId: string) {
    const [account, collections] = await Promise.all([
      dataExportRepository.findProfile(userId),
      dataExportRepository.listCollections(userId),
    ]);
    const { fitProfile, tastePreference, oauthIdentities, notificationPreferences, ...profile } =
      account;
    const { capCollection, truncatedCollections } = createCollectionCapper();

    return {
      exportedAt: new Date().toISOString(),
      collectionLimit: DATA_EXPORT_COLLECTION_LIMIT,
      truncatedCollections,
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
    };
  },
};
