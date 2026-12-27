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
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { tagReportsApi } from "../api/tagReportsApi";
import type {
  ResolveTagReportInput,
  TagReport,
  TagReportStatusValue,
} from "../api/tagReportsSchemas";
import { useInfiniteTagReports } from "../hooks/useInfiniteTagReports";
import { ResolveReportModal } from "./ResolveReportModal";

const TABS: TagReportStatusValue[] = ["OPEN", "ACTIONED", "DISMISSED"];
const TAG_REPORTS_STATUS_FILTER = oneOfFilter<TagReportStatusValue>(TABS, "OPEN");

const TAB_LABEL: Record<TagReportStatusValue, string> = {
  OPEN: "Open",
  ACTIONED: "Actioned",
  DISMISSED: "Dismissed",
};

const REASON_LABEL: Record<TagReport["reason"], string> = {
  COUNTERFEIT: "Counterfeit",
  NOT_GENUINELY_WORN: "Not genuinely worn",
  MISLEADING: "Misleading",
  OFFENSIVE: "Offensive",
  OTHER: "Other",
};

const SOURCE_LABEL: Record<TagReport["source"], string> = {
  PUBLIC_REPORT: "Reported by a viewer",
  BRAND_COUNTERFEIT_REJECTION: "Brand flagged as counterfeit",
};

const REPORT_NOUN = { singular: "report", plural: "reports" };
const ROW_IMAGE_SIZES = "56px";
const SINGLE_FLAG = 1;

const errorText = (error: unknown, fallback: string): string =>
  error instanceof ApiClientError ? error.message : fallback;

export const TagReportsPage = () => {
  const [tab, setTab] = useSearchFilter("status", TAG_REPORTS_STATUS_FILTER);
  const [resolving, setResolving] = useState<TagReport | null>(null);

  const openCount = useQuery({
    queryKey: ["tag-reports", "open-count"],
    queryFn: tagReportsApi.openCount,
  });

  const { data, isLoading, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteTagReports(tab);
  const reports = data?.pages.flatMap((page) => page.items) ?? [];

  const resolve = useApiMutation({
    successMessage: "Report resolved.",
    mutationFn: ({ id, input }: { id: string; input: ResolveTagReportInput }) =>
      tagReportsApi.resolve(id, input),
    invalidateKeys: [["tag-reports"]],
    onSuccess: () => setResolving(null),
  });

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-foreground">Tag reports</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Counterfeit and misleading-tag reports from viewers and brands.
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
        label="Tag reports"
        noun={REPORT_NOUN}
        records={reports}
        isLoading={isLoading}
        errorMessage={error ? "Couldn't load tag reports." : null}
        onRetry={() => void refetch()}
        emptyMessage={`No ${TAB_LABEL[tab].toLowerCase()} reports.`}
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
        hasMedia
        renderRecord={(report) => {
          const { tag, reason, source, note, status, resolutionNote, reporterName } = report;
          const { counterfeitFlagCount, handle } = tag.creator;
          const resolutionShown = status !== "OPEN" && resolutionNote;

          return (
            <RecordRow
              media={
                <BrandProductImage
                  ImageComponent={brandPlatformComponents.ImageComponent}
                  src={tag.lookImageUrl}
                  sizes={ROW_IMAGE_SIZES}
                  className="aspect-3/4 w-14 rounded-lg"
                />
              }
              title={tag.product.name}
              details={
                <>
                  <span className="block">{tag.product.brandName}</span>
                  <span className="block">
                    Tagged by @{handle} · {SOURCE_LABEL[source]}
                    {reporterName ? ` (${reporterName})` : ""} · tag is{" "}
                    {tag.reviewStatus.toLowerCase()}
                  </span>
                </>
              }
              trailing={
                <>
                  <StatusBadge
                    label={REASON_LABEL[reason]}
                    tone={reason === "COUNTERFEIT" ? "negative" : "neutral"}
                  />
                  {counterfeitFlagCount > 0 && (
                    <StatusBadge
                      label={`${counterfeitFlagCount} counterfeit flag${counterfeitFlagCount === SINGLE_FLAG ? "" : "s"}`}
                      tone="negative"
                    />
                  )}
                </>
              }
              actions={
                status === "OPEN" && (
                  <Button size="sm" onClick={() => setResolving(report)}>
                    Resolve
                  </Button>
                )
              }
              footer={
                (note || resolutionShown) && (
                  <div className="space-y-1.5">
                    {note && <p className="text-foreground">&ldquo;{note}&rdquo;</p>}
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
        <ResolveReportModal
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
