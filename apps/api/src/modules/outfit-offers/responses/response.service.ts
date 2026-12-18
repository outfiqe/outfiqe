import { prisma } from "#db/prisma.js";
import {
  BrandActivityAction,
  NotificationType,
  OutfitOfferStatus,
} from "#generated/prisma/enums.js";
import { BRAND_ACTIVITY_TARGET_TYPE } from "#modules/brand-activity/brand-activity.constants.js";
import { brandActivityRepository } from "#modules/brand-activity/brand-activity.repository.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";
import { platformSettingsService } from "#modules/platform-settings/platform-settings.service.js";
import type { DbClient } from "#types/db.types.js";

import { OFFER_CLOSED_REASON, OFFER_VIEWER_SIDE } from "../outfit-offer.constants.js";
import { offerErrors } from "../outfit-offer.errors.js";
import { requireBrandSide, requireCreatorSide } from "../outfit-offer.guards.js";
import { queueOfferNotice } from "../outfit-offer.notifications.js";
import { outfitOfferRepository } from "../outfit-offer.repository.js";
import { closeWithRefund, refundOffer } from "../outfit-offer.settlement.js";
import type { OfferView } from "../outfit-offer.types.js";
import { deadlineAfterDays } from "../outfit-offer.utils.js";
import { reloadView } from "../outfit-offer.views.js";

export const outfitOfferResponseService = {
  async accept(actor: BrandActor, offerId: string): Promise<OfferView> {
    const { userId } = actor;
    const offer = await requireCreatorSide(offerId, actor);
    if (offer.acceptBy && offer.acceptBy <= new Date()) {
      throw offerErrors.invalidTransition("The time to answer this offer has passed.");
    }
    const postWithinDays = await platformSettingsService.get("outfit.offerPostWithinDays");
    const acceptedAt = new Date();
    const isAccepted = await prisma.$transaction(async (tx) => {
      const isMoved = await outfitOfferRepository.moveStatus(
        tx,
        offerId,
        [OutfitOfferStatus.AWAITING_RESPONSE],
        {
          status: OutfitOfferStatus.ACCEPTED,
          acceptedAt,
          postBy: deadlineAfterDays(acceptedAt, postWithinDays),
        },
      );
      if (isMoved && offer.sentById) {
        await queueOfferNotice(tx, {
          offerId,
          type: NotificationType.OUTFIT_OFFER_ACCEPTED,
          recipientIds: [offer.sentById],
          actorId: userId,
        });
      }
      return isMoved;
    });
    if (!isAccepted) throw offerErrors.invalidTransition("This offer can't be accepted now.");
    const alreadyPostedLookId = await outfitOfferRepository.findLiveLookFromVersion(prisma, {
      creatorId: userId,
      outfitId: offer.outfitId,
      outfitVersion: offer.outfitVersion,
    });
    if (alreadyPostedLookId) {
      await outfitOfferResponseService.recordPostedLook(prisma, {
        creatorId: userId,
        outfitId: offer.outfitId,
        outfitVersion: offer.outfitVersion,
        lookId: alreadyPostedLookId,
      });
    }
    return reloadView(offerId, OFFER_VIEWER_SIDE.CREATOR);
  },

  async decline(actor: BrandActor, offerId: string): Promise<OfferView> {
    const { userId } = actor;
    const offer = await requireCreatorSide(offerId, actor);
    const isDeclined = await prisma.$transaction(async (tx) => {
      const isMoved = await closeWithRefund(
        tx,
        offer,
        [OutfitOfferStatus.AWAITING_RESPONSE],
        OutfitOfferStatus.DECLINED,
        OFFER_CLOSED_REASON.DECLINED_BY_CREATOR,
      );
      if (isMoved && offer.sentById) {
        await queueOfferNotice(tx, {
          offerId,
          type: NotificationType.OUTFIT_OFFER_DECLINED,
          recipientIds: [offer.sentById],
          actorId: userId,
        });
      }
      return isMoved;
    });
    if (!isDeclined) throw offerErrors.invalidTransition("This offer can't be declined now.");
    await refundOffer(offerId);
    return reloadView(offerId, OFFER_VIEWER_SIDE.CREATOR);
  },

  async cancel(actor: BrandActor, offerId: string): Promise<OfferView> {
    const offer = await requireBrandSide(offerId, actor);
    const isCancelled = await prisma.$transaction(async (tx) => {
      const isClosed = await closeWithRefund(
        tx,
        offer,
        [OutfitOfferStatus.AWAITING_RESPONSE],
        OutfitOfferStatus.CANCELLED,
        OFFER_CLOSED_REASON.CANCELLED_BY_BRAND,
      );
      if (isClosed) {
        await brandActivityRepository.insert(tx, {
          brandId: offer.brandId,
          actor,
          action: BrandActivityAction.OUTFIT_OFFER_CANCELLED,
          target: { type: BRAND_ACTIVITY_TARGET_TYPE.OUTFIT_OFFER, id: offerId },
          changes: {
            status: { from: OutfitOfferStatus.AWAITING_RESPONSE, to: OutfitOfferStatus.CANCELLED },
          },
        });
      }
      return isClosed;
    });
    if (!isCancelled) {
      throw offerErrors.invalidTransition("Only offers the muse hasn't answered can be cancelled.");
    }
    await refundOffer(offerId);
    return reloadView(offerId, OFFER_VIEWER_SIDE.BRAND);
  },

  async recordPostedLook(
    client: DbClient,
    {
      creatorId,
      outfitId,
      outfitVersion,
      lookId,
    }: { creatorId: string; outfitId: string; outfitVersion: number; lookId: string },
  ): Promise<void> {
    const acceptedOffer = await outfitOfferRepository.findAcceptedForLook(client, {
      creatorId,
      outfitId,
      outfitVersion,
    });
    if (!acceptedOffer) return;
    const holdDays = await platformSettingsService.get("outfit.offerHoldDays");
    const postedAt = new Date();
    await outfitOfferRepository.moveStatus(client, acceptedOffer.id, [OutfitOfferStatus.ACCEPTED], {
      status: OutfitOfferStatus.POSTED,
      lookId,
      postedAt,
      releaseAt: deadlineAfterDays(postedAt, holdDays),
    });
  },
};
