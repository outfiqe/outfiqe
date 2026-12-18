import type { Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { readRequiredIdempotencyKey } from "#middlewares/require-idempotency-key.js";
import { validated } from "#middlewares/validate.js";
import { buildBrandActor } from "#modules/brand-activity/brand-activity.utils.js";
import type { OutfitIdParam } from "#modules/outfits/outfit.schemas.js";

import type {
  AdminOfferActionBody,
  ListAdminOffersQuery,
  ListOffersQuery,
  OfferIdParam,
  SendOfferBody,
} from "./outfit-offer.schemas.js";
import { outfitOfferService } from "./outfit-offer.service.js";

export const outfitOfferController = {
  async send(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { id } = validated.params<OutfitIdParam>(res);
    const body = validated.body<SendOfferBody>(res);
    const sentOffer = await outfitOfferService.send(
      actor,
      id,
      body,
      readRequiredIdempotencyKey(req),
    );
    sendSuccess(
      res,
      sentOffer,
      "Offer created. Finish the payment to send it.",
      HTTP_STATUS.CREATED,
    );
  },

  async listForBuild(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { id } = validated.params<OutfitIdParam>(res);
    const offers = await outfitOfferService.listForBuild(actor, id);
    sendSuccess(res, offers, "Offers on this build.");
  },

  async listSent(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const query = validated.query<ListOffersQuery>(res);
    const page = await outfitOfferService.listSent(actor, query);
    sendSuccess(res, page, "Offers you sent.");
  },

  async listReceived(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const query = validated.query<ListOffersQuery>(res);
    const page = await outfitOfferService.listReceived(actor.userId, query);
    sendSuccess(res, page, "Offers you received.");
  },

  async get(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { offerId } = validated.params<OfferIdParam>(res);
    const offer = await outfitOfferService.get(actor, offerId);
    sendSuccess(res, offer, "Offer.");
  },

  async retryPayment(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { offerId } = validated.params<OfferIdParam>(res);
    const sentOffer = await outfitOfferService.retryPayment(actor, offerId);
    sendSuccess(res, sentOffer, "Payment started.");
  },

  async verifyPayment(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { offerId } = validated.params<OfferIdParam>(res);
    const paymentCheck = await outfitOfferService.verifyPayment(actor, offerId);
    sendSuccess(res, paymentCheck, "Payment checked.");
  },

  async accept(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { offerId } = validated.params<OfferIdParam>(res);
    const offer = await outfitOfferService.accept(actor, offerId);
    sendSuccess(res, offer, "Offer accepted.");
  },

  async decline(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { offerId } = validated.params<OfferIdParam>(res);
    const offer = await outfitOfferService.decline(actor, offerId);
    sendSuccess(res, offer, "Offer declined. The brand is being refunded.");
  },

  async cancel(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { offerId } = validated.params<OfferIdParam>(res);
    const offer = await outfitOfferService.cancel(actor, offerId);
    sendSuccess(res, offer, "Offer cancelled. Your refund is on its way.");
  },

  async listForAdmin(_req: Request, res: Response) {
    const query = validated.query<ListAdminOffersQuery>(res);
    const page = await outfitOfferService.listForAdmin(query);
    sendSuccess(res, page, "Offers.");
  },

  async adminRelease(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const { offerId } = validated.params<OfferIdParam>(res);
    const body = validated.body<AdminOfferActionBody>(res);
    const offer = await outfitOfferService.adminRelease(userId, offerId, body);
    sendSuccess(res, offer, "Offer released to the muse.");
  },

  async adminRefund(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const { offerId } = validated.params<OfferIdParam>(res);
    const body = validated.body<AdminOfferActionBody>(res);
    const offer = await outfitOfferService.adminRefund(userId, offerId, body);
    sendSuccess(res, offer, "Offer refunded.");
  },

  async adminMarkRefunded(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const { offerId } = validated.params<OfferIdParam>(res);
    const body = validated.body<AdminOfferActionBody>(res);
    const offer = await outfitOfferService.adminMarkRefunded(userId, offerId, body);
    sendSuccess(res, offer, "Refund recorded.");
  },
};
