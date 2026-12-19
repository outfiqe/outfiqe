import type { Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";

import { museApplicationReviewService } from "./muse-application.review.service.js";
import type {
  AddMuseApplicationNoteBody,
  ListMuseApplicationsQuery,
  MuseApplicationIdParam,
  RejectMuseApplicationBody,
  RequestMuseApplicationInfoBody,
} from "./muse-application.schemas.js";

export const museApplicationReviewController = {
  async list(_req: Request, res: Response) {
    const query = validated.query<ListMuseApplicationsQuery>(res);
    const page = await museApplicationReviewService.list(query);

    sendSuccess(res, page, "Muse applications.");
  },

  async getDetail(_req: Request, res: Response) {
    const { id } = validated.params<MuseApplicationIdParam>(res);
    const application = await museApplicationReviewService.getDetail(id);

    sendSuccess(res, application, "Muse application.");
  },

  async startReview(_req: Request, res: Response) {
    const { id } = validated.params<MuseApplicationIdParam>(res);
    const { userId } = requireAuthPrincipal(res);
    const application = await museApplicationReviewService.startReview(id, userId);

    sendSuccess(res, application, "Review started.");
  },

  async approve(_req: Request, res: Response) {
    const { id } = validated.params<MuseApplicationIdParam>(res);
    const { userId } = requireAuthPrincipal(res);
    const application = await museApplicationReviewService.approve(id, userId);

    sendSuccess(res, application, "Muse approved.");
  },

  async reject(_req: Request, res: Response) {
    const { id } = validated.params<MuseApplicationIdParam>(res);
    const { userId } = requireAuthPrincipal(res);
    const body = validated.body<RejectMuseApplicationBody>(res);
    const application = await museApplicationReviewService.reject(id, userId, body);

    sendSuccess(res, application, "Muse application rejected.");
  },

  async requestInfo(_req: Request, res: Response) {
    const { id } = validated.params<MuseApplicationIdParam>(res);
    const { userId } = requireAuthPrincipal(res);
    const body = validated.body<RequestMuseApplicationInfoBody>(res);
    const application = await museApplicationReviewService.requestInfo(id, userId, body);

    sendSuccess(res, application, "More information requested.");
  },

  async reopen(_req: Request, res: Response) {
    const { id } = validated.params<MuseApplicationIdParam>(res);
    const { userId } = requireAuthPrincipal(res);
    const application = await museApplicationReviewService.reopen(id, userId);

    sendSuccess(res, application, "Muse application reopened.");
  },

  async addNote(_req: Request, res: Response) {
    const { id } = validated.params<MuseApplicationIdParam>(res);
    const { userId } = requireAuthPrincipal(res);
    const { body } = validated.body<AddMuseApplicationNoteBody>(res);
    const note = await museApplicationReviewService.addNote(id, userId, body);

    sendSuccess(res, note, "Note added.", HTTP_STATUS.CREATED);
  },
};
