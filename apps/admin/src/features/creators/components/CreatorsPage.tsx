import { RecordFilterChips, RecordList, RecordRow, RecordToolbar } from "@outfiqe/components";
import { Avatar, Badge } from "@outfiqe/design-system";
import { formatDateTime } from "@outfiqe/utils";
import { Link } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import { getErrorMessage } from "@/lib/errorMessages";
import { useRecordSearch } from "@/lib/useRecordSearch";
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { useInfiniteMuseApplications } from "../api/creatorsApi";
import type { MuseApplicationRow } from "../api/creatorsSchemas";
import {
  ACTIVE_TAB,
  MUSE_APPLICATION_METHOD_LABEL,
  MUSE_APPLICATION_TAB_VALUES,
  MUSE_APPLICATION_TABS,
  MUSE_EMPTY_TAB_MESSAGE,
  type MuseApplicationTab,
  SEARCH_MAX_LENGTH,
  STATUS_QUERY_KEY,
} from "../constants/museApplication.constants";
import {
  toPhotoCountLabel,
  toRelativeTime,
  toSocialLabel,
  toStatusFilter,
} from "../utils/museApplication.utils";
import { MuseApplicationStatusBadge } from "./MuseApplicationStatusBadge";

const MUSE_TAB_FILTER = oneOfFilter<MuseApplicationTab>(MUSE_APPLICATION_TAB_VALUES, ACTIVE_TAB);
const SEARCH_PLACEHOLDER = "Search by name, handle or email";
const APPLICATION_NOUN = { singular: "application", plural: "applications" };

const MuseApplicationListRow = ({ application }: { application: MuseApplicationRow }) => {
  const { id, applicant, status, method, submittedAt, photoCount, hasReusedPhotos } = application;
  const socialLabel = toSocialLabel(application);
  const methodDetail =
    method === "SOCIAL_PROFILE" && socialLabel ? socialLabel : toPhotoCountLabel(photoCount);

  return (
    <RecordRow
      href={`/creators/${id}`}
      LinkComponent={brandPlatformComponents.LinkComponent}
      media={<Avatar name={applicant.name} imageUrl={applicant.avatarUrl} />}
      title={applicant.name}
      details={
        <>
          <span className="block">@{applicant.handle}</span>
          <span className="block">
            {MUSE_APPLICATION_METHOD_LABEL[method]} · {methodDetail}
          </span>
        </>
      }
      trailing={
        <>
          <MuseApplicationStatusBadge status={status} />
          {hasReusedPhotos && (
            <Badge tone="negative" showDot={false}>
              <TriangleAlert className="size-3" aria-hidden />
              Reused photo
            </Badge>
          )}
          <time
            dateTime={submittedAt}
            title={formatDateTime(submittedAt)}
            className="text-xs text-muted-foreground"
          >
            {toRelativeTime(submittedAt, new Date())}
          </time>
        </>
      }
    />
  );
};

export const CreatorsPage = () => {
  const [tab, setTab] = useSearchFilter(STATUS_QUERY_KEY, MUSE_TAB_FILTER);
  const { searchText, setSearchText, searchTerm } = useRecordSearch();
  const search = searchTerm === "" ? undefined : searchTerm.slice(0, SEARCH_MAX_LENGTH);

  const {
    data: applicationsQuery,
    isLoading,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteMuseApplications({ status: toStatusFilter(tab), search });
  const applications = applicationsQuery?.pages.flatMap((page) => page.applications) ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Muse applications</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Review who wants to become a muse. Open an application to read it and decide.
          </p>
        </div>
        <Link
          to="/creators/invites"
          className="text-sm font-medium text-primary-strong underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Invitations to apply
        </Link>
      </div>

      <RecordToolbar
        search={{
          value: searchText,
          onValueChange: setSearchText,
          label: "Search applications",
          placeholder: SEARCH_PLACEHOLDER,
        }}
      >
        <RecordFilterChips
          label="Application status"
          options={MUSE_APPLICATION_TABS}
          value={tab}
          onChange={setTab}
        />
      </RecordToolbar>

      <RecordList
        label="Muse applications"
        noun={APPLICATION_NOUN}
        records={applications}
        isLoading={isLoading}
        errorMessage={error ? getErrorMessage(error) : null}
        onRetry={() => void refetch()}
        emptyMessage={search ? "No applications match your search." : MUSE_EMPTY_TAB_MESSAGE[tab]}
        hasMore={hasNextPage}
        isLoadingMore={isFetchingNextPage}
        onLoadMore={() => void fetchNextPage()}
        renderRecord={(application) => <MuseApplicationListRow application={application} />}
      />
    </div>
  );
};
