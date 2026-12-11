import type { Request, Response } from "express";

import { sendSuccess } from "#lib/api-response.utils.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";

import type {
  ListModerationRecordsQuery,
  ModerationRecordIdParam,
} from "./moderation-record.schemas.js";
import { moderationRecordService } from "./moderation-record.service.js";

export const moderationRecordController = {
  async list(_req: Request, res: Response) {
    const query = validated.query<ListModerationRecordsQuery>(res);
    const { userId } = requireAuthPrincipal(res);
    const page = await moderationRecordService.listRecords(userId, query);
    sendSuccess(res, page, "Moderation records.");
  },

  async get(_req: Request, res: Response) {
    const { recordId } = validated.params<ModerationRecordIdParam>(res);
    const { userId } = requireAuthPrincipal(res);
    const record = await moderationRecordService.getRecord(userId, recordId);
    sendSuccess(res, record, "Moderation record.");
  },
};
