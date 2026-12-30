import { Button, FormBanner, Skeleton, toast } from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { PUBLISH_STATUS } from "@outfiqe/types";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { SkeletonBadge, SkeletonButton } from "@/components/SkeletonControls";
import { usePlatformPermissions } from "@/features/auth/hooks/usePlatformPermissions";
import { getErrorMessage } from "@/lib/errorMessages";
import { PLATFORM_MANAGE_PERMISSION } from "@/lib/platformManagePermissions";
import { DEFAULT_SKELETON_ROW_COUNT } from "@/lib/skeletons";

import { heroSlidesApi } from "../api/heroSlidesApi";
import type { HeroSlide } from "../api/heroSlidesSchemas";
import { HERO_SLIDES_QUERY_KEY } from "../constants/heroSlides";
import { HeroSlideEditor } from "./HeroSlideEditor";
import { HeroSlideRow } from "./HeroSlideRow";

const NEW_SLIDE = "new-slide";

const HeroSlideRowSkeleton = () => (
  <div
    className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4"
    aria-hidden
  >
    <Skeleton className="size-14 shrink-0 rounded-lg" />
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-2">
        <Skeleton className="h-6 w-40" />
        <SkeletonBadge />
      </div>
      <Skeleton className="mt-1 h-5 w-72 max-w-full" />
    </div>
    <SkeletonButton label="Edit" />
    <SkeletonButton variant="ghost" label="Unpublish" />
  </div>
);

export const HeroSlidesPage = () => {
  const { canUse } = usePlatformPermissions();
  const canManageCatalog = canUse(PLATFORM_MANAGE_PERMISSION.CATALOG);
  const [openEditorId, setOpenEditorId] = useState<string | null>(null);
  const {
    data: heroSlides,
    isLoading,
    error: loadError,
    refetch: retryLoadingSlides,
  } = useQuery({ queryKey: HERO_SLIDES_QUERY_KEY, queryFn: heroSlidesApi.list });

  const toggleStatus = useApiMutation({
    mutationFn: ({ id, status }: HeroSlide) =>
      heroSlidesApi.setStatus(
        id,
        status === PUBLISH_STATUS.PUBLISHED ? PUBLISH_STATUS.DRAFT : PUBLISH_STATUS.PUBLISHED,
      ),
    invalidateKeys: [HERO_SLIDES_QUERY_KEY],
    successMessage: (updated) =>
      updated.status === PUBLISH_STATUS.PUBLISHED
        ? "Hero slide published."
        : "Hero slide unpublished.",
    onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
  });

  const closeEditor = () => setOpenEditorId(null);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-foreground">Hero slides</h1>
        {canManageCatalog && <Button onClick={() => setOpenEditorId(NEW_SLIDE)}>New slide</Button>}
      </div>

      <div className="mt-6 space-y-3">
        {openEditorId === NEW_SLIDE && <HeroSlideEditor onClose={closeEditor} />}

        {isLoading &&
          Array.from({ length: DEFAULT_SKELETON_ROW_COUNT }).map((_, index) => (
            <HeroSlideRowSkeleton key={index} />
          ))}

        {loadError && (
          <div className="flex flex-col items-start gap-3">
            <FormBanner>{getErrorMessage(loadError)}</FormBanner>
            <Button variant="outline" onClick={() => void retryLoadingSlides()}>
              Try again
            </Button>
          </div>
        )}

        {heroSlides?.length === 0 && (
          <p className="text-sm text-muted-foreground">No hero slides yet.</p>
        )}

        {heroSlides?.map((slide) =>
          openEditorId === slide.id ? (
            <HeroSlideEditor key={slide.id} slide={slide} onClose={closeEditor} />
          ) : (
            <HeroSlideRow
              key={slide.id}
              slide={slide}
              canManage={canManageCatalog}
              isStatusPending={toggleStatus.isPending}
              onEdit={() => setOpenEditorId(slide.id)}
              onToggleStatus={() => toggleStatus.mutate(slide)}
            />
          ),
        )}
      </div>
    </div>
  );
};
