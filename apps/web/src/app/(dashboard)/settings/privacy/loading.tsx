import { Skeleton } from "@outfiqe/design-system";

const PRIVACY_SECTION_COUNT = 4;

const PrivacyLoading = () => (
  <div role="status" aria-label="Loading" className="max-w-xl">
    <Skeleton className="h-7 w-28" />
    <div className="mt-6 space-y-6">
      {Array.from({ length: PRIVACY_SECTION_COUNT }).map((_, index) => (
        <Skeleton key={index} className="h-28 w-full rounded-2xl" />
      ))}
    </div>
  </div>
);

export default PrivacyLoading;
