import type { Request, Response } from "express";

import { sendSuccess } from "#lib/api-response.utils.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";
import { buildBrandActor } from "#modules/brand-activity/brand-activity.utils.js";

import type {
  CreateSizeStandardBody,
  SizeStandardIdParam,
  UpdateSizeStandardBody,
} from "./size-standard.schemas.js";
import { sizeStandardService } from "./size-standard.service.js";

const CREATED_STATUS = 201;

export const sizeStandardController = {
  async listMine(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    sendSuccess(res, await sizeStandardService.listMine(userId), "Your size standards.");
  },

  async create(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const body = validated.body<CreateSizeStandardBody>(res);
    const sizeStandard = await sizeStandardService.create(actor, body);
    sendSuccess(res, sizeStandard, "Size standard created.", CREATED_STATUS);
  },

  async update(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { id } = validated.params<SizeStandardIdParam>(res);
    const body = validated.body<UpdateSizeStandardBody>(res);
    sendSuccess(res, await sizeStandardService.update(actor, id, body), "Size standard updated.");
  },

  async archive(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { id } = validated.params<SizeStandardIdParam>(res);
    await sizeStandardService.archive(actor, id);
    sendSuccess(res, null, "Size standard archived.");
  },
};
