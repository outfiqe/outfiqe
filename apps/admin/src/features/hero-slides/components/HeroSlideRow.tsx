import { Badge, Button } from "@outfiqe/design-system";
import { PUBLISH_STATUS } from "@outfiqe/types";

import { ImageUpload } from "@/components/ImageUpload";

import type { HeroSlide, HeroSlideStatusValue } from "../api/heroSlidesSchemas";

const STATUS_TONE: Record<HeroSlideStatusValue, "neutral" | "positive"> = {
  DRAFT: "neutral",
  PUBLISHED: "positive",
};

type HeroSlideRowProps = {
  slide: HeroSlide;
  canManage: boolean;
  isStatusPending: boolean;
  onEdit: () => void;
  onToggleStatus: () => void;
};

export const HeroSlideRow = ({
  slide: { title, tag, ctaLabel, ctaHref, imageUrl, status },
  canManage,
  isStatusPending,
  onEdit,
  onToggleStatus,
}: HeroSlideRowProps) => {
  const isPublished = status === PUBLISH_STATUS.PUBLISHED;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4">
      <ImageUpload value={imageUrl} isReadOnly />

      <div className="min-w-48 flex-1">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-base font-bold text-foreground">{title}</h2>
          <Badge tone={STATUS_TONE[status]} showDot={false}>
            {status}
          </Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {tag} · {ctaLabel} → {ctaHref}
        </p>
      </div>

      {canManage && (
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={onEdit} aria-label={`Edit ${title}`}>
            Edit
          </Button>
          <Button
            variant={isPublished ? "ghost" : "default"}
            onClick={onToggleStatus}
            disabled={isStatusPending}
          >
            {isPublished ? "Unpublish" : "Publish"}
          </Button>
        </div>
      )}
    </div>
  );
};
