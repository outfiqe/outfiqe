import { Button, FormBanner } from "@outfiqe/design-system";
import type { ReactNode } from "react";

import type { RecordNoun } from "./recordList.types";
import { describeRecordCount } from "./recordList.utils";
import { RecordListSkeleton } from "./RecordListSkeleton";

type RecordListProps<TRecord extends { id: string }> = {
  label: string;
  noun: RecordNoun;
  records: TRecord[];
  totalCount?: number;
  loadingPlaceholder?: ReactNode;
  emptyMessage: ReactNode;
  isLoading: boolean;
  errorMessage?: string | null;
  onRetry: () => void;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  hasMedia?: boolean;
} & (
  | { renderRecord: (record: TRecord) => ReactNode; renderRecords?: never }
  | { renderRecords: (records: TRecord[]) => ReactNode; renderRecord?: never }
);

export const RecordList = <TRecord extends { id: string }>({
  label,
  noun,
  records,
  totalCount,
  loadingPlaceholder,
  renderRecord,
  renderRecords,
  emptyMessage,
  isLoading,
  errorMessage,
  onRetry,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
  hasMedia,
}: RecordListProps<TRecord>) => {
  if (isLoading) {
    return (
      loadingPlaceholder ?? (
        <RecordListSkeleton label={`Loading ${noun.plural}`} hasMedia={hasMedia} />
      )
    );
  }

  const hasRecords = records.length > 0;

  return (
    <div className="space-y-3">
      {errorMessage && (
        <div className="space-y-2">
          <FormBanner>{errorMessage}</FormBanner>
          <Button variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        </div>
      )}
      {!errorMessage && !hasRecords && (
        <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {emptyMessage}
        </p>
      )}
      {hasRecords && (
        <>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {totalCount === undefined
              ? describeRecordCount(records.length, hasMore, noun)
              : describeRecordCount(totalCount, false, noun)}
          </p>
          {renderRecords ? (
            renderRecords(records)
          ) : (
            <ul aria-label={label} className="space-y-3">
              {records.map((record) => (
                <li key={record.id}>{renderRecord?.(record)}</li>
              ))}
            </ul>
          )}
        </>
      )}
      {hasRecords && hasMore && onLoadMore && (
        <Button
          variant="outline"
          className="mx-auto"
          isLoading={isLoadingMore}
          onClick={onLoadMore}
        >
          Load more
        </Button>
      )}
    </div>
  );
};
