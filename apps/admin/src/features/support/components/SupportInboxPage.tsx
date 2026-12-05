import { Badge, Button, Checkbox, Input, Select, Skeleton } from "@outfiqe/design-system";
import { formatDate } from "@outfiqe/utils";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useMemo, useState } from "react";

import { SkeletonBadge } from "@/components/SkeletonControls";
import { useAuth } from "@/features/auth/components/AuthContext";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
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
  STATUS_FILTER_VALUES,
  STATUS_LABELS,
  STATUS_TONE,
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

const TICKET_ROW_SKELETON_COUNT = 6;
const TICKET_ROW_CLASS = "block rounded-xl border border-border bg-card p-4";

const TicketRowSkeleton = () => (
  <div className={TICKET_ROW_CLASS} aria-hidden>
    <div className="flex flex-wrap items-center gap-2">
      <Skeleton className="h-4 w-20" />
      <SkeletonBadge />
      <SkeletonBadge />
      <Skeleton className="h-4 w-16" />
    </div>
    <Skeleton className="mt-1.5 h-6 w-72 max-w-full" />
    <Skeleton className="mt-1 h-5 w-64 max-w-full" />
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
  const [search, setSearch] = useState("");
  const [overdueMode, setOverdueMode] = useSearchFilter("overdue", OVERDUE_FILTER);
  const isOverdueOnly = overdueMode === "overdue";

  const filters: SupportInboxFilters = useMemo(
    () => ({
      status: status || undefined,
      category: category || undefined,
      assigneeUserId: assigneeMode === "me" ? meId : undefined,
      unassigned: assigneeMode === "unassigned" ? true : undefined,
      overdue: isOverdueOnly ? true : undefined,
      search: search.trim() || undefined,
    }),
    [status, category, assigneeMode, meId, search, isOverdueOnly],
  );

  const { data, isLoading, error, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useSupportInbox(filters);
  const stats = useSupportStats({ isEnabled: canViewSupportStats });
  const agents = useSupportAgents();
  const agentName = (id: string | null) =>
    id ? (agents.data?.find((agent) => agent.userId === id)?.name ?? "Assigned") : null;

  const tickets = data?.pages.flatMap((page) => page.tickets) ?? [];

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold text-foreground">Support requests</h1>

      {canViewSupportStats && stats.isLoading && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-hidden>
          {STAT_CARD_LABELS.map((label) => (
            <StatCard key={label} label={label} value={<Skeleton className="h-7 w-10" />} />
          ))}
        </div>
      )}

      {stats.data && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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
              {STATUS_LABELS[value]}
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
        <Input
          type="search"
          placeholder="Search subject"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="w-56"
        />
        <label className="flex items-center gap-2 text-sm text-foreground">
          <Checkbox
            checked={isOverdueOnly}
            onChange={(event) => setOverdueMode(event.target.checked ? "overdue" : "all")}
          />
          Overdue responses only
        </label>
      </div>

      <div className="space-y-3">
        {isLoading &&
          Array.from({ length: TICKET_ROW_SKELETON_COUNT }, (_unused, rowIndex) => (
            <TicketRowSkeleton key={rowIndex} />
          ))}
        {error && <p className="text-sm text-destructive">Couldn&apos;t load support requests.</p>}
        {!isLoading && tickets.length === 0 && (
          <p className="text-sm text-muted-foreground">Nothing matches these filters.</p>
        )}

        {tickets.map((ticket) => (
          <Link
            key={ticket.id}
            to="/support/$ticketId"
            params={{ ticketId: ticket.id }}
            className="block rounded-xl border border-border bg-card p-4 transition-colors hover:border-foreground"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">{ticket.reference}</span>
              <Badge tone={STATUS_TONE[ticket.status]} showDot={false}>
                {STATUS_LABELS[ticket.status]}
              </Badge>
              <Badge tone="neutral" showDot={false}>
                {SEGMENT_LABELS[ticket.segment]}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {CATEGORY_LABELS[ticket.category]}
              </span>
              {ticket.isResponseOverdue && (
                <Badge tone="negative" showDot={false}>
                  Response overdue
                </Badge>
              )}
            </div>
            <p className="mt-1.5 font-display text-base font-bold text-foreground">
              {ticket.subject}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {ticket.requesterName} · {agentName(ticket.assigneeUserId) ?? "Unassigned"} ·{" "}
              {relativeTime(ticket.lastCustomerAt ?? ticket.updatedAt)}
              {ticket.responseDueAt && ` · Response due ${formatDate(ticket.responseDueAt)}`}
            </p>
          </Link>
        ))}

        {hasNextPage && (
          <Button
            variant="outline"
            onClick={() => void fetchNextPage()}
            isLoading={isFetchingNextPage}
            className="mx-auto"
          >
            Load more
          </Button>
        )}
      </div>
    </div>
  );
};
