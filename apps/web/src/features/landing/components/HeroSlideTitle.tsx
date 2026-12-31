import type { HeroTitleTone } from "@outfiqe/types";
import { isStatementTitle, splitHeroTitle } from "@outfiqe/utils";

import { cn } from "@/shared/lib/cn";

const STATEMENT_SIZE_CLASS =
  "text-[min(19vw,4.75rem)] sm:text-[length:calc(var(--hero-height)*0.19)]";
const STANDARD_SIZE_CLASS = "text-4xl sm:text-5xl lg:text-6xl";
const TIGHT_LINES_CLASS = "leading-[0.92]";

type HeroSlideTitleProps = {
  title: string;
  isPageHeading: boolean;
  tone?: HeroTitleTone;
};

export const HeroSlideTitle = ({ title, isPageHeading, tone = "LIGHT" }: HeroSlideTitleProps) => {
  const SlideHeading = isPageHeading ? "h1" : "h2";
  const { firstLine, otherLines } = splitHeroTitle(title);

  return (
    <SlideHeading
      className={cn(
        "mt-3 max-w-3xl whitespace-pre-line text-balance font-display font-extrabold tracking-tight text-white",
        isStatementTitle(title) ? STATEMENT_SIZE_CLASS : STANDARD_SIZE_CLASS,
        TIGHT_LINES_CLASS,
      )}
    >
      <span className={cn(tone === "DARK_FIRST_LINE" && "sm:text-neutral-900")}>{firstLine}</span>
      {otherLines && `\n${otherLines}`}
    </SlideHeading>
  );
};
