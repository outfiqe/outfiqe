import { formatNepalDate } from "@/shared/lib/nepalFormatting";

import type { SupportTicket } from "../schemas/support.schema";

const SETTLED_STATUSES: SupportTicket["status"][] = ["RESOLVED", "CLOSED"];

type ResponseDueNoticeProps = Pick<SupportTicket, "status" | "responseDueAt" | "isResponseOverdue">;

export const ResponseDueNotice = ({
  status,
  responseDueAt,
  isResponseOverdue,
}: ResponseDueNoticeProps) => {
  if (!responseDueAt || SETTLED_STATUSES.includes(status)) return null;

  return (
    <span className="block text-xs text-muted-foreground">
      {isResponseOverdue ? "Response overdue since " : "Response due by "}
      {formatNepalDate(responseDueAt)}
    </span>
  );
};
