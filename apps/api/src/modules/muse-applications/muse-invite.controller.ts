import type { Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";

import type {
  CountMuseInvitesQuery,
  CreateMuseInviteBody,
  ListMuseInvitesQuery,
  MuseInviteIdParam,
} from "./muse-invite.schemas.js";
import { museInviteService } from "./muse-invite.service.js";

export const museInviteController = {
  async create(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const body = validated.body<CreateMuseInviteBody>(res);
    const invite = await museInviteService.create(userId, body);

    sendSuccess(res, invite, "Invitation sent.", HTTP_STATUS.CREATED);
  },

  async revoke(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const { id } = validated.params<MuseInviteIdParam>(res);
    const invite = await museInviteService.revoke(userId, id);

    sendSuccess(res, invite, "Invitation withdrawn.");
  },

  async list(_req: Request, res: Response) {
    const query = validated.query<ListMuseInvitesQuery>(res);
    const page = await museInviteService.list(query);

    sendSuccess(res, page, "Muse invitations.");
  },

  async countByStatus(_req: Request, res: Response) {
    const { q } = validated.query<CountMuseInvitesQuery>(res);
    const counts = await museInviteService.countByStatus(q);

    sendSuccess(res, counts, "Muse invitation counts.");
  },
};
