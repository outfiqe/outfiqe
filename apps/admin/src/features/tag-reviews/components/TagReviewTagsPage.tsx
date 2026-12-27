import { RecordFilterChips, RecordList, RecordToolbar } from "@outfiqe/components";
import { Button } from "@outfiqe/design-system";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useState } from "react";

import { BackLink } from "@/components/BackLink";

import type { MetricTag } from "../api/tagReviewsSchemas";
import {
  METRIC_TAG_VIEW_COPY,
  METRIC_TAG_VIEW_ORDER,
  type MetricTagsSearch,
} from "../constants/metricTagViews.constants";
import { POLICY_LABEL, REASON_LABEL, SOURCE_LABEL } from "../constants/tagReviewMetrics.constants";
import { useInfiniteMetricTags } from "../hooks/useInfiniteMetricTags";
import { toMetricTagsSearch } from "../utils/metricTagsSearch.utils";
import { pluralize } from "../utils/tagReviewMetrics.utils";
import { MetricTagDrawer } from "./MetricTagDrawer";
import { MetricTagRow } from "./MetricTagRow";

const FIRST_PAGE_INDEX = 0;

const describeNarrowing = ({ source, reason, policy }: MetricTagsSearch): string | null => {
  if (source) return SOURCE_LABEL[source];
  if (reason) return REASON_LABEL[reason];
  if (policy) return POLICY_LABEL[policy];
  return null;
};

const TAG_NOUN = { singular: "tag", plural: "tags" };
const VIEW_FILTER_OPTIONS = METRIC_TAG_VIEW_ORDER.map((value) => ({
  value,
  label: METRIC_TAG_VIEW_COPY[value].chip,
}));

export const TagReviewTagsPage = () => {
  const search = toMetricTagsSearch(useSearch({ strict: false }));
  const navigate = useNavigate();
  const [openTag, setOpenTag] = useState<MetricTag | null>(null);
  const { data, isLoading, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteMetricTags(search);

  const metricTags = data?.pages.flatMap(({ items }) => items) ?? [];
  const totalCount = data?.pages[FIRST_PAGE_INDEX]?.totalCount;
  const shouldShowTotal = totalCount !== undefined && (hasNextPage || metricTags.length === 0);
  const { view } = search;
  const { title, description, emptyMessage } = METRIC_TAG_VIEW_COPY[view];
  const narrowing = describeNarrowing(search);

  const showView = (nextSearch: MetricTagsSearch) =>
    void navigate({ to: "/tag-reviews/tags", search: nextSearch, replace: true });

  return (
    <div className="space-y-5">
      <div>
        <BackLink to="/tag-reviews">Tag reviews</BackLink>
        <h1 className="mt-2 font-display text-2xl font-bold text-foreground">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>

      <RecordToolbar>
        <RecordFilterChips
          label="Filter tags"
          options={VIEW_FILTER_OPTIONS}
          value={view}
          onChange={(nextView) => showView({ view: nextView })}
        />
        {narrowing && (
          <Button variant="outline" size="sm" onClick={() => showView({ view })}>
            Only: {narrowing}
            <X className="size-4" aria-hidden />
            <span className="sr-only">Show all</span>
          </Button>
        )}
      </RecordToolbar>

      {shouldShowTotal && (
        <p className="text-sm font-medium text-foreground" aria-live="polite">
          {pluralize(totalCount, "tag")}
        </p>
      )}

      <RecordList
        label="Tags"
        noun={TAG_NOUN}
        records={metricTags}
        isLoading={isLoading}
        errorMessage={error ? "Couldn't load these tags." : null}
        onRetry={() => void refetch()}
        emptyMessage={emptyMessage}
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
        hasMedia
        renderRecord={(metricTag) => (
          <MetricTagRow tag={metricTag} onOpen={() => setOpenTag(metricTag)} />
        )}
      />

      {openTag && <MetricTagDrawer tag={openTag} onClose={() => setOpenTag(null)} />}
    </div>
  );
};
