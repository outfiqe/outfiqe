import { BrandProductImage, RecordRow, StatusBadge } from "@outfiqe/components";

import { brandPlatformComponents } from "@/components/brandPlatformComponents";

import type { MetricTag } from "../api/tagReviewsSchemas";
import { describeTagOutcome, toStatusDisplay } from "../utils/metricTagOutcome.utils";
import { formatDuration } from "../utils/tagReviewMetrics.utils";

const ROW_IMAGE_SIZES = "56px";

const describeTiming = ({ reviewStatus, waitHours, hoursToGoLive }: MetricTag): string => {
  if (reviewStatus === "PENDING") return `Waiting ${formatDuration(waitHours)}`;
  if (hoursToGoLive !== null) return `Live after ${formatDuration(hoursToGoLive)}`;
  return `Answered after ${formatDuration(waitHours)}`;
};

export const MetricTagRow = ({ tag, onOpen }: { tag: MetricTag; onOpen: () => void }) => (
  <RecordRow
    onOpen={onOpen}
    openLabel={`View ${tag.product.name}`}
    media={
      <BrandProductImage
        ImageComponent={brandPlatformComponents.ImageComponent}
        src={tag.look.imageUrl}
        sizes={ROW_IMAGE_SIZES}
        className="aspect-3/4 w-14 rounded-lg"
      />
    }
    title={tag.product.name}
    details={
      <>
        <span className="block">
          {tag.brand.name} · tagged by @{tag.creator.handle}
        </span>
        <span className="block">
          {describeTagOutcome(tag)} · {describeTiming(tag)}
        </span>
      </>
    }
    trailing={<StatusBadge {...toStatusDisplay(tag)} />}
  />
);
