import { cn } from "@outfiqe/design-system";
import { isStatementTitle, splitHeroTitle, toFocusObjectPosition } from "@outfiqe/utils";

import type { HeroSlideFormValues } from "../schemas/heroSlideForm.schema";

const PLACEHOLDER = { TAG: "Tag", TITLE: "Your title", BUTTON: "Button" } as const;

const TIGHT_LINES_CLASS = "leading-[0.92]";

const SCREEN = {
  COMPUTER: {
    label: "Computer",
    frameClass: "aspect-16/5",
    fadeClass: "h-2/5",
    textPositionClass: "justify-center pb-[4%] pt-[6%]",
    statementClass: "text-[5.9cqw]",
    standardClass: "text-[4cqw]",
    smallTextClass: "text-[1.4cqw]",
  },
  PHONE: {
    label: "Phone",
    frameClass: "aspect-4/5 max-w-52",
    fadeClass: "h-1/4",
    textPositionClass: "justify-end pb-[16%]",
    statementClass: "text-[19cqw]",
    standardClass: "text-[9cqw]",
    smallTextClass: "text-[4cqw]",
  },
} as const;

type HeroSlidePreviewProps = {
  slide: HeroSlideFormValues;
  screen: keyof typeof SCREEN;
};

export const HeroSlidePreview = ({ slide, screen }: HeroSlidePreviewProps) => {
  const { tag, title, ctaLabel, imageUrl, phoneImageUrl, titleTone, products } = slide;
  const {
    label,
    frameClass,
    fadeClass,
    textPositionClass,
    statementClass,
    standardClass,
    smallTextClass,
  } = SCREEN[screen];
  const isComputer = screen === "COMPUTER";
  const separatePhoneImageUrl = isComputer ? null : phoneImageUrl;
  const shownImageUrl = separatePhoneImageUrl ?? imageUrl;
  const shownTitle = title || PLACEHOLDER.TITLE;
  const { firstLine, otherLines } = splitHeroTitle(shownTitle);
  const isFirstLineDark = isComputer && titleTone === "DARK_FIRST_LINE";

  return (
    <figure className="min-w-0">
      <figcaption className="text-xs text-muted-foreground">{label}</figcaption>
      <div
        className={cn(
          "@container relative mt-1.5 overflow-hidden rounded-lg border border-border bg-secondary",
          frameClass,
        )}
      >
        {shownImageUrl && (
          <img
            src={shownImageUrl}
            alt=""
            className="absolute inset-0 size-full object-cover"
            style={
              separatePhoneImageUrl ? undefined : { objectPosition: toFocusObjectPosition(slide) }
            }
          />
        )}
        {!isFirstLineDark && (
          <div
            aria-hidden
            className="absolute inset-0 bg-linear-to-r from-black/60 via-black/25 to-transparent"
          />
        )}
        <div
          aria-hidden
          className={cn(
            "absolute inset-x-0 bottom-0 bg-linear-to-t from-background from-10% to-transparent",
            fadeClass,
          )}
        />
        <div
          aria-hidden
          className="absolute inset-x-[3%] top-[3%] h-[13%] rounded-full border border-border/60 bg-background/70"
        />

        <div
          className={cn(
            "absolute inset-y-0 left-[4%] flex max-w-[92%] flex-col items-start",
            textPositionClass,
          )}
        >
          <span
            className={cn("rounded-full bg-background/80 px-[1em] text-foreground", smallTextClass)}
          >
            {tag || PLACEHOLDER.TAG}
          </span>
          <p
            className={cn(
              "whitespace-pre-line font-display font-extrabold tracking-tight text-white",
              isStatementTitle(shownTitle) ? statementClass : standardClass,
              TIGHT_LINES_CLASS,
            )}
          >
            <span className={cn(isFirstLineDark && "text-neutral-900")}>{firstLine}</span>
            {otherLines && `\n${otherLines}`}
          </p>
          <span
            className={cn(
              "mt-[0.6em] rounded-full bg-primary px-[1.2em] py-[0.4em] font-semibold text-primary-foreground",
              smallTextClass,
            )}
          >
            {ctaLabel || PLACEHOLDER.BUTTON}
          </span>
        </div>

        {isComputer && products.length > 0 && (
          <div className="absolute inset-y-0 right-[4%] flex items-center gap-[0.6cqw]">
            {products.map(({ id, name }) => (
              <span
                key={id}
                className={cn(
                  "flex aspect-3/4 w-[8cqw] items-end rounded-md bg-card p-[0.5cqw] text-card-foreground shadow",
                  smallTextClass,
                )}
              >
                <span className="truncate">{name}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </figure>
  );
};
