import { cn } from "@outfiqe/design-system";
import type { ReactNode } from "react";

import { RECORD_FOCUS_CLASS_NAME } from "../record-list/recordList.constants";
import type { BrandPlatformComponents } from "./brandDashboard.types";

const ROW_IMAGE_SIZES = "40px";
const ROW_CLASS_NAME = "-mx-2 flex items-center gap-3 rounded-lg px-2 py-2";

export const OverviewListCard = ({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) => (
  <section className="min-w-0 rounded-xl border border-border bg-card p-5">
    <h2 className="font-display text-lg font-bold text-foreground">{title}</h2>
    <p className="mt-1 text-sm text-muted-foreground">{description}</p>
    <div className="mt-3">{children}</div>
  </section>
);

type OverviewListRowProps = BrandPlatformComponents & {
  href?: string;
  imageUrl?: string | null;
  title: string;
  detail: string;
  value: string;
};

export const OverviewListRow = ({
  LinkComponent,
  ImageComponent,
  href,
  imageUrl,
  title,
  detail,
  value,
}: OverviewListRowProps) => {
  const rowContent = (
    <>
      {imageUrl !== undefined && (
        <span className="relative size-10 shrink-0 overflow-hidden rounded-md bg-muted">
          {imageUrl && <ImageComponent src={imageUrl} alt="" sizes={ROW_IMAGE_SIZES} />}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-foreground">{title}</span>
        <span className="block truncate text-xs text-muted-foreground">{detail}</span>
      </span>
      <span className="shrink-0 text-sm font-semibold text-foreground">{value}</span>
    </>
  );

  return href ? (
    <LinkComponent
      href={href}
      className={cn(
        ROW_CLASS_NAME,
        RECORD_FOCUS_CLASS_NAME,
        "cursor-pointer transition-colors hover:bg-muted/60",
      )}
    >
      {rowContent}
    </LinkComponent>
  ) : (
    <div className={ROW_CLASS_NAME}>{rowContent}</div>
  );
};

export const OverviewEmptyLine = ({ children }: { children: ReactNode }) => (
  <p className="rounded-lg bg-muted/60 px-3 py-2.5 text-sm text-muted-foreground">{children}</p>
);
