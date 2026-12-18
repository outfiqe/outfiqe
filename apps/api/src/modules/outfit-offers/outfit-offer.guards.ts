import { BrandPermission } from "#constants/enums/brand-permission.enum.js";
import { prisma } from "#db/prisma.js";
import { refuseSelfDealing, requireBrandAccess } from "#lib/brand-guard.utils.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";

import { OFFER_VIEWER_SIDE } from "./outfit-offer.constants.js";
import { offerErrors } from "./outfit-offer.errors.js";
import { type LoadedOffer, outfitOfferRepository } from "./outfit-offer.repository.js";
import type { OfferViewerSide } from "./outfit-offer.types.js";

const sideFor = (
  offer: LoadedOffer,
  userId: string,
  brandId: string | null,
): OfferViewerSide | null => {
  if (offer.creatorId === userId) return OFFER_VIEWER_SIDE.CREATOR;
  if (brandId !== null && offer.brandId === brandId) return OFFER_VIEWER_SIDE.BRAND;
  return null;
};

export const findViewerBrandId = async (actor: BrandActor): Promise<string | null> => {
  try {
    return await requireBrandAccess(actor, BrandPermission.OUTFIT_OFFERS_MANAGE);
  } catch {
    return null;
  }
};

export const requireOfferForViewer = async (
  offerId: string,
  actor: BrandActor,
): Promise<{ offer: LoadedOffer; side: OfferViewerSide }> => {
  const [offer, brandId] = await Promise.all([
    outfitOfferRepository.findById(prisma, offerId),
    findViewerBrandId(actor),
  ]);
  const side = offer ? sideFor(offer, actor.userId, brandId) : null;
  if (!offer || !side) throw offerErrors.notFound();
  return { offer, side };
};

export const requireBrandSide = async (
  offerId: string,
  actor: BrandActor,
): Promise<LoadedOffer> => {
  const [offer, brandId] = await Promise.all([
    outfitOfferRepository.findById(prisma, offerId),
    findViewerBrandId(actor),
  ]);
  if (!offer || brandId === null || offer.brandId !== brandId) throw offerErrors.notFound();
  if (offer.creatorId === actor.userId) return refuseSelfDealing(actor, brandId);
  return offer;
};

export const requireCreatorSide = async (
  offerId: string,
  actor: BrandActor,
): Promise<LoadedOffer> => {
  const { offer, side } = await requireOfferForViewer(offerId, actor);
  if (side !== OFFER_VIEWER_SIDE.CREATOR) throw offerErrors.notFound();
  return offer;
};
