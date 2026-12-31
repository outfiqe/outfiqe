import { RecordFilterChips, RecordList, type RecordNoun, RecordToolbar } from "@outfiqe/components";
import { type ReactNode, useState } from "react";

import { countRecordsByStatus, matchesSearch } from "./loadedRecordList.utils";

const NO_SEARCH = "";
const EVERY_STATUS = "";
const MIN_RECORDS_TO_FILTER = 6;

type StatusFilter<TRecord, TStatus extends string> = {
  label: string;
  options: readonly { value: TStatus; label: string }[];
  statusOf: (record: TRecord) => TStatus;
};

type LoadedRecordListProps<TRecord extends { id: string }, TStatus extends string> = {
  label: string;
  noun: RecordNoun;
  records: TRecord[];
  searchPlaceholder: string;
  searchableTextsOf: (record: TRecord) => (string | null)[];
  statusFilter?: StatusFilter<TRecord, TStatus>;
  emptyMessage: string;
  isLoading: boolean;
  errorMessage: string | null;
  onRetry: () => void;
  renderRecord: (record: TRecord) => ReactNode;
};

export const LoadedRecordList = <TRecord extends { id: string }, TStatus extends string = never>({
  records,
  searchPlaceholder,
  searchableTextsOf,
  statusFilter,
  emptyMessage,
  ...listProps
}: LoadedRecordListProps<TRecord, TStatus>) => {
  const { label, noun } = listProps;
  const [searchText, setSearchText] = useState(NO_SEARCH);
  const [selectedStatus, setSelectedStatus] = useState<TStatus | typeof EVERY_STATUS>(EVERY_STATUS);

  const canFilter = records.length >= MIN_RECORDS_TO_FILTER;
  const searchTerm = canFilter ? searchText.trim() : NO_SEARCH;
  const activeStatus = canFilter ? selectedStatus : EVERY_STATUS;

  const searchMatches = records.filter((record) =>
    matchesSearch(searchableTextsOf(record), searchTerm),
  );
  const shownRecords =
    statusFilter && activeStatus
      ? searchMatches.filter((record) => statusFilter.statusOf(record) === activeStatus)
      : searchMatches;
  const statusCounts = countRecordsByStatus(searchMatches, statusFilter?.statusOf);

  const describeEmptyList = () => {
    if (searchTerm) return `No ${noun.plural} match "${searchTerm}".`;
    return activeStatus ? `No ${noun.plural} with this status.` : emptyMessage;
  };

  return (
    <div>
      {canFilter && (
        <RecordToolbar
          search={{
            value: searchText,
            onValueChange: setSearchText,
            label: `Search ${label.toLowerCase()}`,
            placeholder: searchPlaceholder,
          }}
        >
          {statusFilter && (
            <RecordFilterChips<TStatus | typeof EVERY_STATUS>
              label={statusFilter.label}
              options={[
                { value: EVERY_STATUS, label: "All", count: searchMatches.length },
                ...statusFilter.options.map((option) => ({
                  ...option,
                  count: statusCounts.get(option.value),
                })),
              ]}
              value={activeStatus}
              onChange={setSelectedStatus}
            />
          )}
        </RecordToolbar>
      )}
      <RecordList {...listProps} records={shownRecords} emptyMessage={describeEmptyList()} />
    </div>
  );
};
