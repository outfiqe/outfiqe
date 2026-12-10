import { z } from "zod";

import { ContentReportTarget, ModerationDecision } from "#generated/prisma/enums.js";

import {
  DEFAULT_MODERATION_RECORD_PAGE_SIZE,
  MAX_MODERATION_RECORD_PAGE_SIZE,
} from "./moderation-record.constants.js";

export const listModerationRecordsQuerySchema = z.object({
  targetType: z.enum(ContentReportTarget).optional(),
  targetId: z.uuid().optional(),
  decision: z.enum(ModerationDecision).optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
  cursor: z.string().min(1).optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_MODERATION_RECORD_PAGE_SIZE)
    .default(DEFAULT_MODERATION_RECORD_PAGE_SIZE),
});

export const moderationRecordIdParamSchema = z.object({ recordId: z.uuid() });

export type ListModerationRecordsQuery = z.infer<typeof listModerationRecordsQuerySchema>;
export type ModerationRecordIdParam = z.infer<typeof moderationRecordIdParamSchema>;
