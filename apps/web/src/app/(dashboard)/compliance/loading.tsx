import { Skeleton } from "@outfiqe/design-system";

const ComplianceLoading = () => (
  <div role="status" aria-label="Loading" className="max-w-xl">
    <Skeleton className="h-7 w-36" />
    <Skeleton className="mt-6 h-24 w-full rounded-2xl" />
    <Skeleton className="mt-4 h-64 w-full rounded-2xl" />
  </div>
);

export default ComplianceLoading;
