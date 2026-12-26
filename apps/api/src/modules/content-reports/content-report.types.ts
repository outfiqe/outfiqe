import type {
  ContentReportReason,
  ContentReportSource,
  ContentReportStatus,
  ContentReportTarget,
  LookDiscoveryStatus,
} from "#generated/prisma/enums.js";
import type { CreateModerationRecordData } from "#modules/moderation-records/moderation-record.types.js";

export type ReportableTarget = {
  authorId: string | null;
};

export type ContentReportTargetPreview = {
  lookId: string | null;
  outfitId: string | null;
  productId: string | null;
  imageUrl: string | null;
  discoveryStatus: LookDiscoveryStatus | null;
  snippet: string;
  isRemoved: boolean;
  author: {
    id: string;
    name: string;
    handle: string | null;
    contentFlagCount: number;
  };
};

export type ContentReportListItem = {
  id: string;
  targetType: ContentReportTarget;
  targetId: string;
  reason: ContentReportReason;
  note: string | null;
  source: ContentReportSource;
  status: ContentReportStatus;
  createdAt: Date;
  resolvedAt: Date | null;
  resolutionNote: string | null;
  reporterName: string | null;
  target: ContentReportTargetPreview | null;
};

export type ContentReportPage = {
  items: ContentReportListItem[];
  nextCursor: string | null;
};

export type ResolvableContentReport = {
  id: string;
  status: ContentReportStatus;
  targetType: ContentReportTarget;
  targetId: string;
  reason: ContentReportReason;
  note: string | null;
  createdAt: Date;
};

export type ResolveReportInput = {
  reportId: string;
  status: ContentReportStatus;
  resolutionNote: string | null;
  resolvedById: string;
  resolvedAt: Date;
  moderationRecord: Omit<
    CreateModerationRecordData,
    "reportId" | "decidedAt" | "decidedBy" | "decidedById"
  >;
};
