import { millisecondsInDay } from "date-fns/constants";

import { ModerationDecision } from "#generated/prisma/enums.js";
import { CONTENT_REPORT_RESOLUTION_ACTION } from "#modules/content-reports/content-report.schemas.js";

type ResolutionAction =
  (typeof CONTENT_REPORT_RESOLUTION_ACTION)[keyof typeof CONTENT_REPORT_RESOLUTION_ACTION];

export const toModerationDecision = (action: ResolutionAction): ModerationDecision => {
  switch (action) {
    case CONTENT_REPORT_RESOLUTION_ACTION.REMOVE_CONTENT:
      return ModerationDecision.REMOVE_CONTENT;
    case CONTENT_REPORT_RESOLUTION_ACTION.DISMISS:
      return ModerationDecision.DISMISS;
    default: {
      const unhandledResolutionAction: never = action;
      throw new Error(`Unhandled resolution action: ${unhandledResolutionAction}`);
    }
  }
};

export const computePurgeAfter = (
  decidedAt: Date,
  retentionDays: number | undefined,
): Date | null =>
  retentionDays === undefined
    ? null
    : new Date(decidedAt.getTime() + retentionDays * millisecondsInDay);
