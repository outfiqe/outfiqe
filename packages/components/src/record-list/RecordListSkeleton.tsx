import { cn, Skeleton } from "@outfiqe/design-system";

import { DEFAULT_RECORD_SKELETON_COUNT, RECORD_CARD_CLASS_NAME } from "./recordList.constants";

type RecordListSkeletonProps = { label: string; hasMedia?: boolean; rowCount?: number };

export const RecordListSkeleton = ({
  label,
  hasMedia = false,
  rowCount = DEFAULT_RECORD_SKELETON_COUNT,
}: RecordListSkeletonProps) => (
  <div role="status" aria-label={label} className="space-y-3">
    {Array.from({ length: rowCount }, (_unused, rowIndex) => (
      <div key={rowIndex} className={cn(RECORD_CARD_CLASS_NAME, "flex items-center gap-4 p-4")}>
        {hasMedia && <Skeleton className="aspect-3/4 w-14 shrink-0 rounded-lg" />}
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-4 w-40 max-w-full" />
          <Skeleton className="h-3 w-64 max-w-full" />
        </div>
        <Skeleton className="h-7 w-20 shrink-0 rounded-full" />
      </div>
    ))}
  </div>
);
