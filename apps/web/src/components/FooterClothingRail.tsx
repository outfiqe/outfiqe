import { Fragment } from "react";

import { cn } from "@/shared/lib/cn";

import { FooterTag } from "./FooterTag";
import { FOOTER_LINK_GROUPS } from "./siteFooter.constants";

const SECOND_ROW_FIRST_TAG_INDEX = 2;

const Rail = ({ className }: { className?: string }) => (
  <div
    aria-hidden
    className={cn(
      "col-span-full h-2.5 rounded-full bg-linear-to-b from-border via-muted-foreground/80 to-muted-foreground",
      className,
    )}
  />
);

export const FooterClothingRail = () => (
  <div className="grid grid-cols-2 items-start gap-x-3 sm:gap-x-6 lg:grid-cols-4 lg:gap-x-8">
    <Rail />
    {FOOTER_LINK_GROUPS.map((group, index) => (
      <Fragment key={group.title}>
        {index === SECOND_ROW_FIRST_TAG_INDEX && <Rail className="mt-10 lg:hidden" />}
        <FooterTag {...group} />
      </Fragment>
    ))}
  </div>
);
