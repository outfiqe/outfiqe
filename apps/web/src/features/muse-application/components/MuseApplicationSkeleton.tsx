import { Skeleton } from "@outfiqe/design-system";

export const MuseApplicationSkeleton = () => (
  <div className="space-y-4" role="status" aria-label="Loading your application">
    <Skeleton className="h-8 w-2/3" />
    <Skeleton className="h-24 w-full" />
    <Skeleton className="h-40 w-full" />
  </div>
);
