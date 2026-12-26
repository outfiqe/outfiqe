import { addDays } from "date-fns/addDays";
import { subDays } from "date-fns/subDays";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { AppError } from "#middlewares/error-handler.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { platformAudit } from "#modules/platform-audit/platform-audit.service.js";
import type { DbClient } from "#types/db.types.js";

import {
  MODERATION_RECORD_AUDIT_TARGET_TYPE,
  POSTING_RESTRICTION_DAYS,
  REPEAT_VIOLATION_WINDOW_DAYS,
  VIOLATIONS_BEFORE_POSTING_RESTRICTION,
} from "./moderation-record.constants.js";
import { moderationRecordRepository } from "./moderation-record.repository.js";
import type { ListModerationRecordsQuery } from "./moderation-record.schemas.js";
import type { ModerationRecordPage, ModerationRecordView } from "./moderation-record.types.js";

export const moderationRecordService = {
  async restrictPostingForRepeatViolations(
    authorId: string,
    now: Date,
    tx: DbClient,
  ): Promise<boolean> {
    const violationCount = await moderationRecordRepository.countUpheldViolationsByAuthor(
      authorId,
      subDays(now, REPEAT_VIOLATION_WINDOW_DAYS),
      tx,
    );
    if (violationCount < VIOLATIONS_BEFORE_POSTING_RESTRICTION) return false;

    await moderationRecordRepository.extendPostingRestriction(
      authorId,
      addDays(now, POSTING_RESTRICTION_DAYS),
      tx,
    );
    return true;
  },

  async listRecords(
    viewerUserId: string,
    query: ListModerationRecordsQuery,
  ): Promise<ModerationRecordPage> {
    const page = await moderationRecordRepository.list(query);
    const { cursor, limit, ...appliedFilters } = query;
    await platformAudit.record({
      actorUserId: viewerUserId,
      action: PLATFORM_AUDIT_ACTION.MODERATION_RECORD_VIEWED,
      summary: "Viewed the moderation record list",
      targetType: MODERATION_RECORD_AUDIT_TARGET_TYPE,
      metadata: { appliedFilters, hasCursor: cursor !== undefined, limit },
    });
    return page;
  },

  async getRecord(viewerUserId: string, recordId: string): Promise<ModerationRecordView> {
    const record = await moderationRecordRepository.findById(recordId);
    if (!record) {
      throw new AppError(
        "MODERATION_RECORD_NOT_FOUND",
        "This moderation record doesn't exist.",
        HTTP_STATUS.NOT_FOUND,
      );
    }
    await platformAudit.record({
      actorUserId: viewerUserId,
      action: PLATFORM_AUDIT_ACTION.MODERATION_RECORD_VIEWED,
      summary: "Viewed a moderation record",
      targetType: MODERATION_RECORD_AUDIT_TARGET_TYPE,
      targetId: recordId,
    });
    return record;
  },
};
