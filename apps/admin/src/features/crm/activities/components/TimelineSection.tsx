import { Button, FormBanner, Select, Skeleton } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { formatRupees } from "@outfiqe/utils";
import { useQuery } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";

import { getErrorMessage } from "@/lib/errorMessages";

import { useCrmPermissions } from "../../hooks/useCrmPermissions";
import { formatDateTime, toPlainWords } from "../../utils/format.utils";
import { crmActivitiesApi } from "../api/activitiesApi";
import {
  CRM_ACTIVITY_TYPES,
  type CrmActivityTypeValue,
  type CrmSubjectTypeValue,
  type TimelineEntry,
} from "../api/activitiesSchemas";

const isActivityType = (value: string): value is CrmActivityTypeValue =>
  (CRM_ACTIVITY_TYPES as readonly string[]).includes(value);

const toActivityType = (value: string): CrmActivityTypeValue =>
  isActivityType(value) ? value : "NOTE";

const entryLine = (entry: TimelineEntry): string =>
  entry.kind === "activity"
    ? `${toPlainWords(entry.activityType)}${entry.authorName ? ` · ${entry.authorName}` : ""} — ${entry.body}`
    : `order ${entry.orderId.slice(0, 8)} · ${entry.itemCount} item${entry.itemCount === 1 ? "" : "s"} · ${formatRupees(entry.amount)} · ${entry.paymentStatus.toLowerCase()} / ${entry.fulfilmentStatus.toLowerCase()}`;

type TimelineSectionProps = {
  subjectType: CrmSubjectTypeValue;
  subjectId: string;
};

const ACTIVITIES_WRITE_PERMISSION = "activities:write";
const TIMELINE_SKELETON_ROW_COUNT = 4;

const TimelineSkeleton = () => (
  <ul className="space-y-2 text-sm" aria-hidden>
    {Array.from({ length: TIMELINE_SKELETON_ROW_COUNT }, (_unused, rowIndex) => (
      <li
        key={rowIndex}
        className="flex items-start justify-between gap-3 rounded-lg border border-border p-3"
      >
        <Skeleton className="h-5 w-72 max-w-full" />
        <Skeleton className="h-4 w-32 shrink-0" />
      </li>
    ))}
  </ul>
);

export const TimelineSection = ({ subjectType, subjectId }: TimelineSectionProps) => {
  const subject = { subjectType, subjectId };
  const { getBlockedReason } = useCrmPermissions();
  const blockedReason = getBlockedReason(ACTIVITIES_WRITE_PERMISSION);
  const queryKey = ["crm-timeline", subjectType, subjectId];

  const {
    data: timeline,
    isLoading,
    error,
  } = useQuery({
    queryKey,
    queryFn: () => crmActivitiesApi.getTimeline(subject),
  });

  const [activityType, setActivityType] = useState<CrmActivityTypeValue>("NOTE");
  const [body, setBody] = useState("");

  const logActivity = useApiMutation({
    mutationFn: () =>
      crmActivitiesApi.logActivity(subject, { type: activityType, body: body.trim() }),
    invalidateKeys: [queryKey],
    onSuccess: () => setBody(""),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (body.trim().length > 0) logActivity.mutate();
  };

  return (
    <section>
      <h2 className="font-display text-base font-bold text-foreground">Timeline</h2>

      <form onSubmit={submit} className="mt-2 flex flex-wrap items-end gap-2">
        <Select
          aria-label="Activity type"
          disabled={Boolean(blockedReason)}
          value={activityType}
          onChange={(event) => setActivityType(toActivityType(event.target.value))}
          className="w-32"
        >
          {CRM_ACTIVITY_TYPES.map((type) => (
            <option key={type} value={type}>
              {toPlainWords(type)}
            </option>
          ))}
        </Select>
        <input
          aria-label="Activity note"
          disabled={Boolean(blockedReason)}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Log a note, call, message or email…"
          className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3.5 py-2 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-50"
        />
        <Button
          type="submit"
          size="sm"
          disabledReason={blockedReason}
          disabled={body.trim().length === 0}
          isLoading={logActivity.isPending}
        >
          Log
        </Button>
      </form>

      {logActivity.isError && (
        <FormBanner className="mt-2">{getErrorMessage(logActivity.error)}</FormBanner>
      )}

      <div className="mt-4">
        {isLoading && <TimelineSkeleton />}
        {error && <FormBanner>{getErrorMessage(error)}</FormBanner>}

        {timeline && timeline.partial && (
          <FormBanner tone="neutral">
            Showing logged activity only — live order history is temporarily unavailable.
          </FormBanner>
        )}

        {timeline && timeline.entries.length === 0 && (
          <p className="text-sm text-muted-foreground">No activity yet.</p>
        )}

        {timeline && timeline.entries.length > 0 && (
          <ul className="space-y-2 text-sm">
            {timeline.entries.map((entry) => (
              <li
                key={entry.id}
                className="flex items-start justify-between gap-3 rounded-lg border border-border p-3"
              >
                <span>{entryLine(entry)}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {formatDateTime(entry.at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};
