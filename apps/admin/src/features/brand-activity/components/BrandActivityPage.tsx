import { Button, DateInput, FilterChip, FormBanner, Skeleton } from "@outfiqe/design-system";

import { AuditFilterPicker } from "@/components/AuditFilterPicker";
import { BrandPermissionGate } from "@/features/brand-workspace/components/BrandPermissionGate";
import { BRAND_PERMISSION } from "@/features/brand-workspace/constants/brandPermission.constants";
import { toDayRange } from "@/features/crm/activities/utils/taskDue.utils";
import { CrmPageHeader } from "@/features/crm/components/CrmPageHeader";
import { getErrorMessage } from "@/lib/errorMessages";
import { rawTextFilter, useSearchFilter } from "@/lib/useSearchFilter";

import { ALL_AREAS_VALUE } from "../constants/brandActivity.constants";
import { useBrandActivity, useBrandActivityFilterOptions } from "../hooks/useBrandActivity";
import { toAreaLabel } from "../utils/brandActivity.utils";
import { ActivityEntryRow } from "./ActivityEntryRow";

const ROW_SKELETON_COUNT = 6;

const BrandActivityPageContent = () => {
  const [area, setArea] = useSearchFilter("area", rawTextFilter);
  const [actorUserId, setActorUserId] = useSearchFilter("who", rawTextFilter);
  const [dateFrom, setDateFrom] = useSearchFilter("from", rawTextFilter);
  const [dateTo, setDateTo] = useSearchFilter("to", rawTextFilter);

  const filters = {
    area: area || undefined,
    actorUserId: actorUserId || undefined,
    from: toDayRange(dateFrom, "start"),
    to: toDayRange(dateTo, "end"),
  };
  const hasFilters = Boolean(area || actorUserId || dateFrom || dateTo);

  const { data: filterOptions, isLoading: areChoicesLoading } = useBrandActivityFilterOptions();
  const { data, isLoading, error, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useBrandActivity(filters);
  const entries = data?.pages.flatMap((page) => page.entries) ?? [];

  return (
    <div>
      <CrmPageHeader
        title="Activity"
        description="Who changed what in your brand, newest first, including attempts that were refused."
      />

      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Area">
        <FilterChip isSelected={area === ALL_AREAS_VALUE} onClick={() => setArea(ALL_AREAS_VALUE)}>
          Everything
        </FilterChip>
        {filterOptions?.areas.map((areaName) => (
          <FilterChip
            key={areaName}
            isSelected={area === areaName}
            onClick={() => setArea(areaName)}
          >
            {toAreaLabel(areaName)}
          </FilterChip>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <AuditFilterPicker
          label="Who did it"
          placeholder="Search your team"
          choices={filterOptions?.actors.map(({ id, name }) => ({ value: id, label: name })) ?? []}
          selectedValue={actorUserId}
          isLoading={areChoicesLoading}
          onSelect={setActorUserId}
        />
        <DateInput
          aria-label="From date"
          max={dateTo}
          value={dateFrom}
          onChange={(event) => setDateFrom(event.target.value)}
          className="w-40 max-sm:w-full"
        />
        <DateInput
          aria-label="To date"
          min={dateFrom}
          value={dateTo}
          onChange={(event) => setDateTo(event.target.value)}
          className="w-40 max-sm:w-full"
        />
      </div>

      <div className="mt-6">
        {isLoading && (
          <div role="status" aria-label="Loading activity" className="space-y-3">
            {Array.from({ length: ROW_SKELETON_COUNT }, (_unused, rowIndex) => (
              <Skeleton key={rowIndex} className="h-16 w-full rounded-xl" />
            ))}
          </div>
        )}
        {error && <FormBanner>{getErrorMessage(error)}</FormBanner>}
        {data && entries.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {hasFilters
              ? "Nothing matches these filters."
              : "No activity yet. Changes to products, orders and your team will appear here."}
          </p>
        )}
        {entries.length > 0 && (
          <ul className="space-y-3">
            {entries.map((entry) => (
              <ActivityEntryRow key={entry.id} entry={entry} />
            ))}
          </ul>
        )}
        {hasNextPage && (
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            isLoading={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
          >
            Load more
          </Button>
        )}
      </div>
    </div>
  );
};

export const BrandActivityPage = () => (
  <BrandPermissionGate permission={BRAND_PERMISSION.ACTIVITY_LOG_VIEW}>
    <BrandActivityPageContent />
  </BrandPermissionGate>
);
