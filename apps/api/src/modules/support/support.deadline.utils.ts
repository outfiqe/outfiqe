import { addDays } from "date-fns/addDays";
import { isAfter } from "date-fns/isAfter";
import { subDays } from "date-fns/subDays";

import type { Prisma } from "#generated/prisma/client.js";
import type { SupportCategory, SupportStatus } from "#generated/prisma/enums.js";

import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_RESPONSE_DAYS,
  RESOLVED_STATUSES,
} from "./support.constants.js";

type ComplaintTicket = { category: SupportCategory; status: SupportStatus; createdAt: Date };

export const toResponseDeadline = (
  { category, status, createdAt }: ComplaintTicket,
  now: Date,
): { responseDueAt: string | null; isResponseOverdue: boolean } => {
  if (!COMPLAINT_CATEGORIES.includes(category)) {
    return { responseDueAt: null, isResponseOverdue: false };
  }

  const dueAt = addDays(createdAt, COMPLAINT_RESPONSE_DAYS);
  return {
    responseDueAt: dueAt.toISOString(),
    isResponseOverdue: !RESOLVED_STATUSES.includes(status) && isAfter(now, dueAt),
  };
};

export const buildOverdueComplaintWhere = (now: Date): Prisma.SupportTicketWhereInput => ({
  category: { in: COMPLAINT_CATEGORIES },
  status: { notIn: RESOLVED_STATUSES },
  createdAt: { lt: subDays(now, COMPLAINT_RESPONSE_DAYS) },
});
