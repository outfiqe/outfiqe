"use client";

import { Button, Skeleton } from "@outfiqe/design-system";
import { ChevronLeft, ChevronRight, SlidersHorizontal } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useCategories } from "@/features/categories/hooks/useCategories";
import { visibleTasteCategories } from "@/features/categories/utils/visibleTasteCategories";
import { type AudienceChoice, AudienceFilter } from "@/shared/components/AudienceFilter";
import { getAvatarColor } from "@/shared/lib/avatarColor";
import { cn } from "@/shared/lib/cn";

import { TASTE_TILE_PLACEHOLDER_COUNT, TASTE_TILE_SIZE_CLASS } from "../constants/tasteLayout";
import { useCategorySelection } from "../context/CategorySelectionContext";
import {
  resolveActiveCategorySlug,
  resolveDisplayCategories,
} from "../utils/resolveTasteCategories";
import { scrollToTasteResults } from "../utils/scrollToTasteResults";
import { toTasteFilterQuery } from "../utils/tasteFilterQuery";
import { CustomizeTasteModal } from "./CustomizeTasteModal";

const SCROLL_STEP_PX = 320;
const SCROLL_END_TOLERANCE_PX = 1;

export const TasteCategories = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const categories = useCategories();
  const {
    storedTasteSlugs,
    isTasteCustomized,
    saveTasteSlugs,
    resetTasteSlugs,
    pendingCategorySlug,
    markCategoryPending,
    audienceChoice: { isAudienceFilterEnabled, audience, markAudiencePending },
  } = useCategorySelection();
  const [isCustomizeOpen, setIsCustomizeOpen] = useState(false);

  const allCategories = categories.data ?? [];
  const deepLinkedSlug = searchParams.get("category");
  const visibleCategories = visibleTasteCategories(allCategories, storedTasteSlugs);
  const displayCategories = resolveDisplayCategories(
    allCategories,
    storedTasteSlugs,
    deepLinkedSlug,
  );

  const resolvedSlug = resolveActiveCategorySlug(displayCategories, deepLinkedSlug);
  const isNavigating = pendingCategorySlug !== null;
  const activeSlug = pendingCategorySlug ?? resolvedSlug;

  const canCustomize = allCategories.length > visibleCategories.length || isTasteCustomized;

  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);

  const updateScrollability = () => {
    const scroller = scrollerRef.current;
    if (!scroller) return;

    setCanScrollPrev(scroller.scrollLeft > 0);
    setCanScrollNext(
      scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - SCROLL_END_TOLERANCE_PX,
    );
  };

  useEffect(() => {
    updateScrollability();
    window.addEventListener("resize", updateScrollability);
    return () => window.removeEventListener("resize", updateScrollability);
  }, [displayCategories.length, categories.isLoading]);

  const scrollByStep = (direction: 1 | -1) => {
    scrollerRef.current?.scrollBy({ left: direction * SCROLL_STEP_PX, behavior: "smooth" });
  };

  const selectCategory = (slug: string) => {
    markCategoryPending(slug);
    router.replace(`/?${toTasteFilterQuery({ categorySlug: slug, audience })}`, { scroll: false });
    scrollToTasteResults();
  };

  const selectAudience = (chosenAudience: AudienceChoice) => {
    if (!activeSlug) return;
    markAudiencePending(chosenAudience);
    const query = toTasteFilterQuery({
      categorySlug: activeSlug,
      typeId: searchParams.get("type") ?? undefined,
      audience: chosenAudience,
    });
    router.replace(`/?${query}`, { scroll: false });
  };

  const hasNoCategories = !categories.isLoading && allCategories.length === 0;

  return (
    <section className="relative px-6 pb-4 pt-4 sm:pb-6 sm:pt-6 lg:px-10">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-primary-strong">
            Start here
          </span>
          <h2 className="mt-2 font-display text-2xl font-bold text-foreground sm:text-3xl">
            Explore your taste
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
            Pick a look you like. We&apos;ll show you what fits it, across every brand we carry.
          </p>
        </div>
        {isAudienceFilterEnabled && !hasNoCategories && (
          <AudienceFilter
            value={audience}
            onChange={selectAudience}
            className="w-full bg-card sm:w-auto [&>button]:flex-1"
          />
        )}
      </div>

      {hasNoCategories && (
        <p className="mt-8 text-sm text-muted-foreground">No categories yet — check back soon.</p>
      )}

      {categories.isLoading && (
        <div className="-mx-2 mt-5 flex gap-3 overflow-hidden p-2">
          {Array.from({ length: TASTE_TILE_PLACEHOLDER_COUNT }).map((_, index) => (
            <Skeleton key={index} className={cn("rounded-2xl", TASTE_TILE_SIZE_CLASS)} />
          ))}
        </div>
      )}

      {!hasNoCategories && !categories.isLoading && (
        <div className="relative mt-5">
          <div
            ref={scrollerRef}
            onScroll={updateScrollability}
            aria-busy={isNavigating}
            className={cn(
              "-mx-2 flex gap-3 overflow-x-auto p-2",
              "[-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            )}
          >
            {displayCategories.map((category) => (
              <Button
                key={category.slug}
                variant="ghost"
                onClick={() => selectCategory(category.slug)}
                style={
                  category.imageUrl
                    ? {
                        backgroundImage: `linear-gradient(to top, rgba(20,16,14,0.75), rgba(20,16,14,0.05)), url(${category.imageUrl})`,
                      }
                    : { backgroundColor: getAvatarColor(category.slug) }
                }
                className={cn(
                  "relative items-end justify-start rounded-2xl bg-cover bg-center p-3 text-left font-normal transition-transform hover:-translate-y-0.5 hover:bg-transparent",
                  TASTE_TILE_SIZE_CLASS,
                  category.slug === activeSlug &&
                    "ring-2 ring-primary ring-offset-2 ring-offset-background",
                )}
              >
                <span className="text-[11px] font-bold uppercase tracking-wide text-white sm:text-xs">
                  {category.name}
                </span>
              </Button>
            ))}

            {canCustomize && (
              <button
                type="button"
                onClick={() => setIsCustomizeOpen(true)}
                className={cn(
                  "flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border text-muted-foreground transition-colors hover:border-foreground hover:text-foreground",
                  TASTE_TILE_SIZE_CLASS,
                )}
              >
                <SlidersHorizontal className="size-5" />
                <span className="text-[11px] font-bold uppercase tracking-wide sm:text-xs">
                  Customize
                </span>
              </button>
            )}
          </div>

          {canScrollPrev && (
            <button
              type="button"
              onClick={() => scrollByStep(-1)}
              aria-label="Scroll categories left"
              className="absolute left-0 top-1/2 flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition-colors hover:bg-muted"
            >
              <ChevronLeft className="size-4" />
            </button>
          )}

          {canScrollNext && (
            <button
              type="button"
              onClick={() => scrollByStep(1)}
              aria-label="Scroll categories right"
              className="absolute right-0 top-1/2 flex size-8 translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition-colors hover:bg-muted"
            >
              <ChevronRight className="size-4" />
            </button>
          )}
        </div>
      )}

      {isCustomizeOpen && (
        <CustomizeTasteModal
          allCategories={allCategories}
          selectedSlugs={visibleCategories.map((category) => category.slug)}
          onSave={saveTasteSlugs}
          onReset={resetTasteSlugs}
          onClose={() => setIsCustomizeOpen(false)}
        />
      )}
    </section>
  );
};
