import { cn } from "@outfiqe/design-system";
import type { ReactNode } from "react";

import { BRAND_CARD_CLASS_NAME, BRAND_FOCUS_CLASS_NAME } from "./brandDashboard.constants";
import type { BrandPlatformComponents } from "./brandDashboard.types";
import { BrandProductImage } from "./BrandProductImage";

const ROW_IMAGE_SIZES = "56px";
const ROW_BODY_CLASS_NAME = "flex min-w-0 flex-1 basis-64 items-center gap-4 rounded-2xl p-4";

type BrandListRowProps = BrandPlatformComponents & {
  imageUrl: string | null;
  title: ReactNode;
  details: ReactNode;
  trailing?: ReactNode;
  actions?: ReactNode;
  href?: string;
};

export const BrandListRow = ({
  LinkComponent,
  ImageComponent,
  imageUrl,
  title,
  details,
  trailing,
  actions,
  href,
}: BrandListRowProps) => {
  const body = (
    <>
      <BrandProductImage
        ImageComponent={ImageComponent}
        src={imageUrl}
        sizes={ROW_IMAGE_SIZES}
        className="aspect-3/4 w-14 rounded-lg"
      />
      <span className="block min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-foreground">{title}</span>
        <span className="mt-1 block space-y-1 break-words text-xs text-muted-foreground">
          {details}
        </span>
      </span>
      {trailing && (
        <span className="flex max-w-[45%] shrink-0 flex-col items-end gap-1.5 text-right">
          {trailing}
        </span>
      )}
    </>
  );

  return (
    <div
      className={cn(
        BRAND_CARD_CLASS_NAME,
        "flex flex-wrap items-center transition-colors",
        href && "hover:bg-muted/40",
      )}
    >
      {href ? (
        <LinkComponent
          href={href}
          className={cn(ROW_BODY_CLASS_NAME, BRAND_FOCUS_CLASS_NAME, "cursor-pointer")}
        >
          {body}
        </LinkComponent>
      ) : (
        <div className={ROW_BODY_CLASS_NAME}>{body}</div>
      )}
      {actions && (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-4 sm:py-4 sm:pl-0">{actions}</div>
      )}
    </div>
  );
};
