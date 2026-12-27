import {
  BrandProductImage,
  RecordFilterChips,
  RecordList,
  RecordRow,
  RecordToolbar,
  StatusBadge,
} from "@outfiqe/components";
import { Button } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import { ApiClientError } from "@/lib/apiClient";
import {
  LOOK_DISCOVERY_STATUS_LABEL,
  LOOK_DISCOVERY_STATUS_TONE,
} from "@/lib/lookDiscovery.constants";
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { contentReportsApi } from "../api/contentReportsApi";
import type {
  ContentReport,
  ContentReportStatusValue,
  ResolveContentReportInput,
} from "../api/contentReportsSchemas";
import { useInfiniteContentReports } from "../hooks/useInfiniteContentReports";
import {
  reportedAuthorLabel,
  reportedContentHref,
  TARGET_NOUN,
} from "../utils/contentReportTarget";
import { ResolveContentReportModal } from "./ResolveContentReportModal";

const TABS: ContentReportStatusValue[] = ["OPEN", "ACTIONED", "DISMISSED"];
const CONTENT_REPORTS_STATUS_FILTER = oneOfFilter<ContentReportStatusValue>(TABS, "OPEN");

const TAB_LABEL: Record<ContentReportStatusValue, string> = {
  OPEN: "Open",
  ACTIONED: "Actioned",
  DISMISSED: "Dismissed",
};

const REASON_LABEL: Record<ContentReport["reason"], string> = {
  SPAM: "Spam",
  HARASSMENT_OR_BULLYING: "Harassment or bullying",
  HATE_SPEECH: "Hate speech",
  NUDITY_OR_SEXUAL_CONTENT: "Nudity or sexual content",
  VIOLENCE_OR_DANGEROUS_ACTS: "Violence or dangerous acts",
  SCAM_OR_MISLEADING: "Scam or misleading",
  INTELLECTUAL_PROPERTY: "Intellectual property",
  COUNTERFEIT: "Counterfeit",
  NOT_FASHION: "Not fashion-related",
  OTHER: "Other",
};

const SERIOUS_REASONS: ContentReport["reason"][] = ["HATE_SPEECH", "HARASSMENT_OR_BULLYING"];
const REPORT_NOUN = { singular: "report", plural: "reports" };
const ROW_IMAGE_SIZES = "56px";
const SINGLE_REMOVAL = 1;

const errorText = (error: unknown, fallback: string): string =>
  error instanceof ApiClientError ? error.message : fallback;

export const ContentReportsPage = () => {
  const [tab, setTab] = useSearchFilter("status", CONTENT_REPORTS_STATUS_FILTER);
  const [resolving, setResolving] = useState<ContentReport | null>(null);

  const openCount = useQuery({
    queryKey: ["content-reports", "open-count"],
    queryFn: contentReportsApi.openCount,
  });

  const { data, isLoading, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteContentReports(tab);
  const reports = data?.pages.flatMap((page) => page.items) ?? [];

  const resolve = useApiMutation({
    successMessage: "Report resolved.",
    mutationFn: ({ id, input }: { id: string; input: ResolveContentReportInput }) =>
      contentReportsApi.resolve(id, input),
    invalidateKeys: [["content-reports"]],
    onSuccess: () => setResolving(null),
  });

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-foreground">Content reports</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Drops and chimes flagged by viewers.
        {openCount.data ? ` ${openCount.data} open.` : ""}
      </p>

      <RecordToolbar>
        <RecordFilterChips
          label="Filter by status"
          options={TABS.map((status) => ({
            value: status,
            label: TAB_LABEL[status],
            count: status === "OPEN" ? openCount.data : undefined,
          }))}
          value={tab}
          onChange={setTab}
        />
      </RecordToolbar>

      <RecordList
        label="Content reports"
        noun={REPORT_NOUN}
        records={reports}
        isLoading={isLoading}
        errorMessage={error ? "Couldn't load content reports." : null}
        onRetry={() => void refetch()}
        emptyMessage={`No ${TAB_LABEL[tab].toLowerCase()} reports.`}
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
        hasMedia
        renderRecord={(report) => {
          const { target, targetType, reason, source, note, status, resolutionNote } = report;
          const targetNoun = TARGET_NOUN[targetType];
          const contentHref = target ? reportedContentHref(target) : null;
          const isAutomatic = source === "SYSTEM_DUPLICATE_IMAGE";
          const resolutionShown = status !== "OPEN" && resolutionNote;
          const priorRemovals = target?.author.contentFlagCount ?? 0;

          return (
            <RecordRow
              media={
                target?.imageUrl && (
                  <BrandProductImage
                    ImageComponent={brandPlatformComponents.ImageComponent}
                    src={target.imageUrl}
                    sizes={ROW_IMAGE_SIZES}
                    className="aspect-3/4 w-14 rounded-lg"
                  />
                )
              }
              title={`Reported ${targetNoun}`}
              details={
                target ? (
                  <span className="block">
                    By {reportedAuthorLabel(target)}
                    {report.reporterName ? ` · Reported by ${report.reporterName}` : ""}
                  </span>
                ) : (
                  <span className="block">This {targetNoun} no longer exists.</span>
                )
              }
              trailing={
                <>
                  <StatusBadge
                    label={REASON_LABEL[reason]}
                    tone={SERIOUS_REASONS.includes(reason) ? "negative" : "neutral"}
                  />
                  {isAutomatic && (
                    <StatusBadge label="Duplicate photo (automatic)" tone="negative" />
                  )}
                  {target?.discoveryStatus && (
                    <StatusBadge
                      label={LOOK_DISCOVERY_STATUS_LABEL[target.discoveryStatus]}
                      tone={LOOK_DISCOVERY_STATUS_TONE[target.discoveryStatus]}
                    />
                  )}
                  {target?.isRemoved && <StatusBadge label="Already removed" tone="neutral" />}
                  {priorRemovals > 0 && (
                    <StatusBadge
                      label={`${priorRemovals} prior removal${priorRemovals === SINGLE_REMOVAL ? "" : "s"}`}
                      tone="negative"
                    />
                  )}
                </>
              }
              actions={
                (contentHref || status === "OPEN") && (
                  <>
                    {contentHref && (
                      <Button variant="outline" size="sm" asChild>
                        <a href={contentHref} target="_blank" rel="noreferrer">
                          View {targetNoun}
                        </a>
                      </Button>
                    )}
                    {status === "OPEN" && (
                      <Button size="sm" onClick={() => setResolving(report)}>
                        Resolve
                      </Button>
                    )}
                  </>
                )
              }
              footer={
                (target?.snippet || note || resolutionShown) && (
                  <div className="space-y-1.5">
                    {target?.snippet && (
                      <p className="line-clamp-2 text-foreground">&ldquo;{target.snippet}&rdquo;</p>
                    )}
                    {note && (
                      <p className="text-foreground">
                        {isAutomatic ? "Automatic note" : "Reporter note"}: &ldquo;{note}&rdquo;
                      </p>
                    )}
                    {resolutionShown && (
                      <p className="text-xs text-muted-foreground">Resolution: {resolutionNote}</p>
                    )}
                  </div>
                )
              }
            />
          );
        }}
      />

      {resolving && (
        <ResolveContentReportModal
          report={resolving}
          isPending={resolve.isPending}
          errorMessage={
            resolve.isError ? errorText(resolve.error, "Couldn't resolve this report.") : null
          }
          onConfirm={(input) => resolve.mutate({ id: resolving.id, input })}
          onCancel={() => setResolving(null)}
        />
      )}
    </div>
  );
};
