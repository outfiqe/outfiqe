import { RecordList, RecordRow, RecordToolbar, StatusBadge } from "@outfiqe/components";
import { Checkbox, Select, Skeleton } from "@outfiqe/design-system";
import { formatDate } from "@outfiqe/utils";
import { type ReactNode, useMemo } from "react";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import { useAuth } from "@/features/auth/components/AuthContext";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { useRecordSearch } from "@/lib/useRecordSearch";
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import type {
  SupportCategoryValue,
  SupportInboxFilters,
  SupportStatusValue,
} from "../api/supportSchemas";
import {
  CATEGORY_FILTER_VALUES,
  CATEGORY_LABELS,
  SEGMENT_LABELS,
  STATUS_DESCRIPTION,
  STATUS_FILTER_VALUES,
} from "../constants/support.constants";
import { useSupportAgents } from "../hooks/useSupportAgents";
import { useSupportInbox } from "../hooks/useSupportInbox";
import { useSupportStats } from "../hooks/useSupportStats";

const NO_FILTER = "";
type AssigneeMode = "all" | "me" | "unassigned";
const ASSIGNEE_MODES: AssigneeMode[] = ["all", "me", "unassigned"];
const ASSIGNEE_MODE_FILTER = oneOfFilter<AssigneeMode>(ASSIGNEE_MODES, "all");
const SUPPORT_STATUS_FILTER = oneOfFilter<SupportStatusValue | typeof NO_FILTER>(
  STATUS_FILTER_VALUES,
  NO_FILTER,
);
const SUPPORT_CATEGORY_FILTER = oneOfFilter<SupportCategoryValue | typeof NO_FILTER>(
  CATEGORY_FILTER_VALUES,
  NO_FILTER,
);

type OverdueMode = "all" | "overdue";
const OVERDUE_FILTER = oneOfFilter<OverdueMode>(["all", "overdue"], "all");

const relativeTime = (iso: string): string => {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 60) return `${Math.max(minutes, 1)}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
};

const STAT_CARD_LABELS = ["Open", "Unassigned", "Awaiting us", "Oldest waiting"];

const StatCard = ({ label, value }: { label: string; value: ReactNode }) => (
  <div className="rounded-xl border border-border bg-card px-4 py-3">
    <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
    <div className="mt-1 font-display text-xl font-bold text-foreground">{value}</div>
  </div>
);

export const SupportInboxPage = () => {
  const { state } = useAuth();
  const meId = state.status === "signed-in" ? state.user.id : undefined;
  const { canUse } = usePlatformPermissions();
  const canViewSupportStats = canUse(PLATFORM_MANAGE_PERMISSION.SUPPORT_SETTINGS);

  const [assigneeMode, setAssigneeMode] = useSearchFilter("assignee", ASSIGNEE_MODE_FILTER);
  const [status, setStatus] = useSearchFilter("status", SUPPORT_STATUS_FILTER);
  const [category, setCategory] = useSearchFilter("category", SUPPORT_CATEGORY_FILTER);
  const { searchText, setSearchText, searchTerm } = useRecordSearch();
  const [overdueMode, setOverdueMode] = useSearchFilter("overdue", OVERDUE_FILTER);
  const isOverdueOnly = overdueMode === "overdue";

  const filters: SupportInboxFilters = useMemo(
    () => ({
      status: status || undefined,
      category: category || undefined,
      assigneeUserId: assigneeMode === "me" ? meId : undefined,
      unassigned: assigneeMode === "unassigned" ? true : undefined,
      overdue: isOverdueOnly ? true : undefined,
      search: searchTerm || undefined,
    }),
    [status, category, assigneeMode, meId, searchTerm, isOverdueOnly],
  );

  const { data, isLoading, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useSupportInbox(filters);
  const stats = useSupportStats({ isEnabled: canViewSupportStats });
  const agents = useSupportAgents();
  const agentName = (id: string | null) =>
    id ? (agents.data?.find((agent) => agent.userId === id)?.name ?? "Assigned") : null;

  const tickets = data?.pages.flatMap((page) => page.tickets) ?? [];

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-foreground">Support requests</h1>

      {canViewSupportStats && stats.isLoading && (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-hidden>
          {STAT_CARD_LABELS.map((label) => (
            <StatCard key={label} label={label} value={<Skeleton className="h-7 w-10" />} />
          ))}
        </div>
      )}

      {stats.data && (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="Open" value={stats.data.open} />
          <StatCard label="Unassigned" value={stats.data.unassigned} />
          <StatCard label="Awaiting us" value={stats.data.awaitingUs} />
          <StatCard
            label="Oldest waiting"
            value={
              stats.data.oldestWaitingAgeHours === null
                ? "—"
                : `${stats.data.oldestWaitingAgeHours}h`
            }
          />
        </div>
      )}

      <RecordToolbar
        search={{
          value: searchText,
          onValueChange: setSearchText,
          label: "Search subject",
          placeholder: "Search subject",
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={assigneeMode}
            onChange={(event) => setAssigneeMode(event.target.value as typeof assigneeMode)}
            className="w-40"
            aria-label="Filter by assignee"
          >
            <option value="all">All assignees</option>
            <option value="me">Assigned to me</option>
            <option value="unassigned">Unassigned</option>
          </Select>
          <Select
            value={status}
            onChange={(event) => setStatus(event.target.value as SupportStatusValue | "")}
            className="w-44"
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            {STATUS_FILTER_VALUES.map((value) => (
              <option key={value} value={value}>
                {STATUS_DESCRIPTION[value].label}
              </option>
            ))}
          </Select>
          <Select
            value={category}
            onChange={(event) => setCategory(event.target.value as SupportCategoryValue | "")}
            className="w-44"
            aria-label="Filter by category"
          >
            <option value="">All categories</option>
            {CATEGORY_FILTER_VALUES.map((value) => (
              <option key={value} value={value}>
                {CATEGORY_LABELS[value]}
              </option>
            ))}
          </Select>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <Checkbox
              checked={isOverdueOnly}
              onChange={(event) => setOverdueMode(event.target.checked ? "overdue" : "all")}
            />
            Overdue responses only
          </label>
        </div>
      </RecordToolbar>

      <RecordList
        label="Support requests"
        noun={{ singular: "request", plural: "requests" }}
        records={tickets}
        renderRecord={(ticket) => (
          <RecordRow
            href={`/support/${ticket.id}`}
            LinkComponent={brandPlatformComponents.LinkComponent}
            title={ticket.subject}
            details={
              <>
                <span className="block">
                  <span className="font-mono">{ticket.reference}</span> ·{" "}
                  {SEGMENT_LABELS[ticket.segment]} · {CATEGORY_LABELS[ticket.category]}
                </span>
                <span className="block">
                  {ticket.requesterName} · {agentName(ticket.assigneeUserId) ?? "Unassigned"} ·{" "}
                  {relativeTime(ticket.lastCustomerAt ?? ticket.updatedAt)}
                  {ticket.responseDueAt && ` · Response due ${formatDate(ticket.responseDueAt)}`}
                </span>
              </>
            }
            trailing={
              <>
                <StatusBadge {...STATUS_DESCRIPTION[ticket.status]} />
                {ticket.isResponseOverdue && (
                  <StatusBadge label="Response overdue" tone="negative" />
                )}
              </>
            }
          />
        )}
        emptyMessage="Nothing matches these filters."
        isLoading={isLoading}
        errorMessage={error ? "Couldn't load support requests." : null}
        onRetry={() => void refetch()}
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
      />
    </div>
  );
};
