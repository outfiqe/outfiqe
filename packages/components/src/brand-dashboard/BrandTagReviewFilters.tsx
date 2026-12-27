import { FilterMenu, Tabs, TabsList, TabsTrigger } from "@outfiqe/design-system";
import type { ReactNode } from "react";

import {
  TAG_AUTHOR_FILTER_ALL,
  TAG_AUTHOR_FILTERS,
  TAG_REVIEW_TABS,
} from "./brandDashboard.constants";
import type {
  BrandTagAuthor,
  BrandTagAuthorFilter,
  BrandTagStatusTab,
} from "./brandDashboard.types";

type BrandTagReviewFiltersProps = {
  status: BrandTagStatusTab;
  authorFilter: BrandTagAuthorFilter;
  pendingTotal: number;
  pendingByAuthor: Record<BrandTagAuthor, number> | undefined;
  onStatusChange: (status: BrandTagStatusTab) => void;
  onAuthorFilterChange: (authorFilter: BrandTagAuthorFilter) => void;
  onStatusIntent?: (status: BrandTagStatusTab) => void;
  selectedTabHint?: ReactNode;
};

export const BrandTagReviewFilters = ({
  status,
  authorFilter,
  pendingTotal,
  pendingByAuthor,
  onStatusChange,
  onAuthorFilterChange,
  onStatusIntent,
  selectedTabHint,
}: BrandTagReviewFiltersProps) => {
  const authorOptions = TAG_AUTHOR_FILTERS.map(({ value, label }) => {
    const waitingCount =
      value === TAG_AUTHOR_FILTER_ALL ? pendingTotal : (pendingByAuthor?.[value] ?? 0);
    return { value, label: status === "PENDING" ? `${label} (${waitingCount})` : label };
  });
  const chooseStatus = (chosenStatus: string) => {
    const matchingTab = TAG_REVIEW_TABS.find((tab) => tab.status === chosenStatus);
    if (matchingTab) onStatusChange(matchingTab.status);
  };

  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
      <Tabs value={status} onValueChange={chooseStatus}>
        <TabsList>
          {TAG_REVIEW_TABS.map((tab) => (
            <TabsTrigger
              key={tab.status}
              value={tab.status}
              onPointerEnter={() => onStatusIntent?.(tab.status)}
              onFocus={() => onStatusIntent?.(tab.status)}
            >
              {tab.label}
              {tab.status === "PENDING" && pendingTotal ? ` (${pendingTotal})` : ""}
              {tab.status === status && selectedTabHint}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <FilterMenu
        label="Tagged by"
        options={authorOptions}
        value={authorFilter}
        defaultValue={TAG_AUTHOR_FILTER_ALL}
        onChange={onAuthorFilterChange}
      />
    </div>
  );
};
