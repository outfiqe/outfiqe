import type {
  ContentReportReason,
  ContentReportTarget,
  ModerationDecidedBy,
  ModerationDecision,
} from "#generated/prisma/enums.js";

export type ModerationRecordView = {
  id: string;
  reportId: string;
  targetType: ContentReportTarget;
  targetId: string;
  reportReason: ContentReportReason;
  reportNote: string | null;
  reportedAt: Date;
  decision: ModerationDecision;
  decisionNote: string | null;
  decidedAt: Date;
  decidedBy: ModerationDecidedBy;
  decidedById: string | null;
  decidedByName: string | null;
  targetExisted: boolean | null;
  isBackfilled: boolean;
  purgeAfter: Date | null;
  createdAt: Date;
};

export type ModerationRecordPage = {
  items: ModerationRecordView[];
  nextCursor: string | null;
};

export type CreateModerationRecordData = {
  reportId: string;
  targetType: ContentReportTarget;
  targetId: string;
  reportReason: ContentReportReason;
  reportNote: string | null;
  reportedAt: Date;
  decision: ModerationDecision;
  decisionNote: string | null;
  decidedAt: Date;
  decidedBy: ModerationDecidedBy;
  decidedById: string | null;
  targetExisted: boolean;
  purgeAfter: Date | null;
};

export type ModerationRecordListFilters = {
  targetType?: ContentReportTarget;
  targetId?: string;
  decision?: ModerationDecision;
  from?: string;
  to?: string;
  cursor?: string;
  limit: number;
};
