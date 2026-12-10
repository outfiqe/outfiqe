import { Router } from "express";

import { validate } from "#middlewares/validate.js";
import { platformGuards } from "#modules/platform-access/platform-access.guards.js";

import { moderationRecordController } from "./moderation-record.controller.js";
import {
  listModerationRecordsQuerySchema,
  moderationRecordIdParamSchema,
} from "./moderation-record.schemas.js";

export const moderationRecordRoutes = Router();

moderationRecordRoutes.get(
  "/",
  ...platformGuards.moderationRecordsRead,
  validate({ query: listModerationRecordsQuerySchema }),
  moderationRecordController.list,
);

moderationRecordRoutes.get(
  "/:recordId",
  ...platformGuards.moderationRecordsRead,
  validate({ params: moderationRecordIdParamSchema }),
  moderationRecordController.get,
);
