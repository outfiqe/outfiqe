import {
  RecordFilterChips,
  type RecordFilterOption,
  RecordList,
  RecordRow,
  RecordToolbar,
  StatusBadge,
} from "@outfiqe/components";
import { Badge, Tabs, TabsContent, TabsList, TabsTrigger } from "@outfiqe/design-system";
import { formatDateTime } from "@outfiqe/utils";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";
import { getErrorMessage } from "@/lib/errorMessages";
import { useRecordSearch } from "@/lib/useRecordSearch";
import { oneOfFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { useAdminBuilds } from "../api/outfitBuildsApi";
import {
  BUILD_STATUSES,
  BUILD_VISIBILITIES,
  type BuildStatus,
  type BuildVisibility,
} from "../api/outfitBuildsSchemas";
import { BUILD_STATUS_LABEL, BUILD_VISIBILITY_LABEL } from "../constants/buildLabels.constants";
import { BuildMetricsSection } from "./BuildMetricsSection";

const ANY_VALUE = "";
const BUILDS_TAB = { LIST: "list", METRICS: "metrics" } as const;

const STATUS_FILTER = oneOfFilter<BuildStatus | typeof ANY_VALUE>(BUILD_STATUSES, ANY_VALUE);
const VISIBILITY_FILTER = oneOfFilter<BuildVisibility | typeof ANY_VALUE>(
  BUILD_VISIBILITIES,
  ANY_VALUE,
);

const STATUS_OPTIONS: RecordFilterOption<BuildStatus | typeof ANY_VALUE>[] = [
  { value: ANY_VALUE, label: "Any status" },
  ...BUILD_STATUSES.map((status) => ({ value: status, label: BUILD_STATUS_LABEL[status] })),
];
const VISIBILITY_OPTIONS: RecordFilterOption<BuildVisibility | typeof ANY_VALUE>[] = [
  { value: ANY_VALUE, label: "Anyone" },
  ...BUILD_VISIBILITIES.map((visibility) => ({
    value: visibility,
    label: BUILD_VISIBILITY_LABEL[visibility],
  })),
];

const BuildList = () => {
  const { searchText, setSearchText, searchTerm } = useRecordSearch();
  const [status, setStatus] = useSearchFilter("status", STATUS_FILTER);
  const [visibility, setVisibility] = useSearchFilter("visibility", VISIBILITY_FILTER);
  const builds = useAdminBuilds({
    search: searchTerm || undefined,
    status: status || undefined,
    visibility: visibility || undefined,
  });
  const buildRows = builds.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div>
      <RecordToolbar
        search={{
          value: searchText,
          onValueChange: setSearchText,
          label: "Title or owner",
          placeholder: "Search by title or owner",
        }}
      >
        <RecordFilterChips
          label="Status"
          options={STATUS_OPTIONS}
          value={status}
          onChange={setStatus}
        />
        <RecordFilterChips
          label="Who can see it"
          options={VISIBILITY_OPTIONS}
          value={visibility}
          onChange={setVisibility}
        />
      </RecordToolbar>

      <RecordList
        label="Outfit builds"
        noun={{ singular: "build", plural: "builds" }}
        records={buildRows}
        renderRecord={(build) => (
          <RecordRow
            href={`/outfit-builds/${build.id}`}
            LinkComponent={brandPlatformComponents.LinkComponent}
            title={build.title ?? "Untitled build"}
            details={
              <>
                <span className="block">
                  {build.owner ? `${build.owner.name} (@${build.owner.handle})` : "No owner"} ·{" "}
                  {build.memberCount} people · {build.itemCount} items · {build.photoCount} photos ·{" "}
                  {build.likeCount} likes · {build.commentCount} comments
                  {build.isStartedInChat ? " · started in a chat" : ""}
                </span>
                <span className="block">Updated {formatDateTime(build.updatedAt)}</span>
              </>
            }
            trailing={
              <>
                <StatusBadge label={BUILD_STATUS_LABEL[build.status]} tone="neutral" />
                <Badge tone="neutral" showDot={false}>
                  {BUILD_VISIBILITY_LABEL[build.visibility]}
                </Badge>
                {build.removedAt && <StatusBadge label="Removed" tone="negative" />}
              </>
            }
          />
        )}
        emptyMessage="No builds match."
        isLoading={builds.isLoading}
        errorMessage={builds.error ? getErrorMessage(builds.error) : null}
        onRetry={() => void builds.refetch()}
        hasMore={builds.hasNextPage}
        isLoadingMore={builds.isFetchingNextPage}
        onLoadMore={() => void builds.fetchNextPage()}
      />
    </div>
  );
};

export const OutfitBuildsPage = () => (
  <div className="space-y-6">
    <div>
      <h1 className="font-display text-2xl font-bold text-foreground">Outfit builds</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Look up any build, see its history, and unlock or archive it when needed.
      </p>
    </div>
    <Tabs defaultValue={BUILDS_TAB.LIST}>
      <TabsList>
        <TabsTrigger value={BUILDS_TAB.LIST}>Builds</TabsTrigger>
        <TabsTrigger value={BUILDS_TAB.METRICS}>Metrics</TabsTrigger>
      </TabsList>
      <TabsContent value={BUILDS_TAB.LIST} className="mt-4">
        <BuildList />
      </TabsContent>
      <TabsContent value={BUILDS_TAB.METRICS} className="mt-4">
        <BuildMetricsSection />
      </TabsContent>
    </Tabs>
  </div>
);
