import { Avatar, Badge, Button, FormBanner, SearchInput, Skeleton } from "@outfiqe/design-system";
import { useDebouncedValue } from "@outfiqe/hooks";
import { formatDateTime } from "@outfiqe/utils";
import { Link } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";

import { getErrorMessage } from "@/lib/errorMessages";
import { oneOfFilter, rawTextFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { useInfiniteMuseApplications } from "../api/creatorsApi";
import type { MuseApplicationRow } from "../api/creatorsSchemas";
import {
  ACTIVE_TAB,
  MUSE_APPLICATION_METHOD_LABEL,
  MUSE_APPLICATION_TAB_VALUES,
  MUSE_APPLICATION_TABS,
  MUSE_EMPTY_TAB_MESSAGE,
  type MuseApplicationTab,
  NOTHING,
  SEARCH_DEBOUNCE_MS,
  SEARCH_MAX_LENGTH,
  SEARCH_QUERY_KEY,
  SKELETON_ROW_COUNT,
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
const ROW_CLASS =
  "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4";
const SEARCH_PLACEHOLDER = "Search by name, handle or email";

const MuseApplicationRowSkeleton = () => (
  <div className={ROW_CLASS} aria-hidden>
    <div className="flex items-center gap-3">
      <Skeleton className="size-10 rounded-full" />
      <div>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="mt-1 h-4 w-28" />
      </div>
    </div>
    <Skeleton className="h-6 w-28 rounded-full" />
  </div>
);

const MuseApplicationListRow = ({ application }: { application: MuseApplicationRow }) => {
  const { id, applicant, status, method, submittedAt, photoCount, hasReusedPhotos } = application;
  const socialLabel = toSocialLabel(application);
  const methodLabel = MUSE_APPLICATION_METHOD_LABEL[method];
  const methodDetail =
    method === "SOCIAL_PROFILE" && socialLabel ? socialLabel : toPhotoCountLabel(photoCount);

  return (
    <li>
      <Link
        to="/creators/$applicationId"
        params={{ applicationId: id }}
        className={`${ROW_CLASS} cursor-pointer transition-colors hover:border-foreground focus-visible:border-foreground`}
      >
        <div className="flex items-center gap-3">
          <Avatar name={applicant.name} imageUrl={applicant.avatarUrl} />
          <div>
            <p className="font-medium text-foreground">{applicant.name}</p>
            <p className="text-sm text-muted-foreground">@{applicant.handle}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="neutral" showDot={false}>
            {MUSE_APPLICATION_METHOD_LABEL[method]} · {methodDetail}
          </Badge>
          {hasReusedPhotos && (
            <Badge tone="negative" showDot={false}>
              <TriangleAlert className="size-3" aria-hidden />
              Reused photo
            </Badge>
          )}
          <MuseApplicationStatusBadge status={status} />
          <time
            dateTime={submittedAt}
            title={formatDateTime(submittedAt)}
            className="text-xs text-muted-foreground"
          >
            {toRelativeTime(submittedAt, new Date())}
          </time>
        </div>
      </Link>
    </li>
  );
};

export const CreatorsPage = () => {
  const [tab, setTab] = useSearchFilter(STATUS_QUERY_KEY, MUSE_TAB_FILTER);
  const [searchText, setSearchText] = useSearchFilter(SEARCH_QUERY_KEY, rawTextFilter);
  const debouncedSearch = useDebouncedValue(searchText, SEARCH_DEBOUNCE_MS).trim();
  const search = debouncedSearch === "" ? undefined : debouncedSearch.slice(0, SEARCH_MAX_LENGTH);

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
  const isEmpty = !isLoading && !error && applications.length === NOTHING;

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

      <div role="tablist" aria-label="Application status" className="flex flex-wrap gap-2">
        {MUSE_APPLICATION_TABS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={`cursor-pointer rounded-full px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
              tab === value
                ? "bg-foreground text-background"
                : "border border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <SearchInput
        value={searchText}
        onValueChange={setSearchText}
        placeholder={SEARCH_PLACEHOLDER}
        ariaLabel="Search applications"
        className="max-w-sm"
      />

      <div className="space-y-3">
        {isLoading &&
          Array.from({ length: SKELETON_ROW_COUNT }, (_unused, rowIndex) => (
            <MuseApplicationRowSkeleton key={rowIndex} />
          ))}
        {error && (
          <FormBanner>
            <p>{getErrorMessage(error)}</p>
            <Button size="sm" variant="outline" className="mt-2" onClick={() => void refetch()}>
              Try again
            </Button>
          </FormBanner>
        )}
        {isEmpty && (
          <p className="text-sm text-muted-foreground">
            {search ? "No applications match your search." : MUSE_EMPTY_TAB_MESSAGE[tab]}
          </p>
        )}

        <ul className="space-y-3">
          {applications.map((application) => (
            <MuseApplicationListRow key={application.id} application={application} />
          ))}
        </ul>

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
