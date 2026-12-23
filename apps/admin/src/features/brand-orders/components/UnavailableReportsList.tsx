import { Badge } from "@outfiqe/design-system";
import { formatDate } from "@outfiqe/utils";

import { UNAVAILABLE_REPORT_STATUS_LABEL } from "../constants/brandOrders.constants";
import { useUnavailableItemReports } from "../hooks/useUnavailableItemReports";

export const UnavailableReportsList = ({ groupId }: { groupId: string }) => {
  const { data: reports = [] } = useUnavailableItemReports(groupId);

  if (reports.length === 0) return null;

  return (
    <section className="rounded-2xl border border-border p-4">
      <h2 className="text-sm font-semibold text-foreground">Items you reported as unavailable</h2>
      <ul className="mt-3 space-y-3">
        {reports.map(
          ({ id, productName, sizeLabel, qty, reason, status, decisionNote, createdAt }) => (
            <li key={id} className="break-words text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium text-foreground">
                  {productName} · {sizeLabel} · {qty} missing
                </p>
                <Badge tone={status === "REJECTED" ? "negative" : "neutral"} showDot={false}>
                  {UNAVAILABLE_REPORT_STATUS_LABEL[status]}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {formatDate(createdAt)} · {reason}
              </p>
              {decisionNote && <p className="mt-1 text-xs text-muted-foreground">{decisionNote}</p>}
            </li>
          ),
        )}
      </ul>
    </section>
  );
};
