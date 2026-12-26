import { Skeleton } from "@outfiqe/design-system";

export const MusePathPanelSkeleton = () => (
  <div className="space-y-4" role="status" aria-label="Loading your path to muse">
    <Skeleton className="h-8 w-1/2" />
    <Skeleton className="h-32 w-full" />
    <Skeleton className="h-24 w-full" />
  </div>
);
