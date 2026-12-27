import { cn } from "@outfiqe/design-system";
import type { ReactNode } from "react";

import { RECORD_CARD_CLASS_NAME, RECORD_FOCUS_CLASS_NAME } from "./recordList.constants";
import type { RecordLinkComponent } from "./recordList.types";

const ROW_BODY_CLASS_NAME =
  "flex min-w-0 flex-1 basis-64 items-center gap-4 rounded-2xl p-4 text-left";

type RecordRowProps = {
  href?: string;
  LinkComponent?: RecordLinkComponent;
  onOpen?: () => void;
  openLabel?: string;
  media?: ReactNode;
  title: ReactNode;
  details?: ReactNode;
  trailing?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
};

export const RecordRow = ({
  href,
  LinkComponent,
  onOpen,
  openLabel,
  media,
  title,
  details,
  trailing,
  actions,
  footer,
}: RecordRowProps) => {
  const isLink = href !== undefined && LinkComponent !== undefined;
  const isOpenable = isLink || onOpen !== undefined;
  const openableBodyClassName = cn(ROW_BODY_CLASS_NAME, RECORD_FOCUS_CLASS_NAME, "cursor-pointer");
  const body = (
    <>
      {media}
      <span className="block min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-foreground">{title}</span>
        {details && (
          <span className="mt-1 block space-y-1 break-words text-xs text-muted-foreground">
            {details}
          </span>
        )}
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
      className={cn(RECORD_CARD_CLASS_NAME, "transition-colors", isOpenable && "hover:bg-muted/40")}
    >
      <div className="flex flex-wrap items-center">
        {isLink && (
          <LinkComponent href={href} className={openableBodyClassName}>
            {body}
          </LinkComponent>
        )}
        {!isLink && onOpen && (
          <button
            type="button"
            onClick={onOpen}
            aria-label={openLabel}
            className={openableBodyClassName}
          >
            {body}
          </button>
        )}
        {!isOpenable && <div className={ROW_BODY_CLASS_NAME}>{body}</div>}
        {actions && (
          <div className="flex flex-wrap items-center gap-2 px-4 pb-4 sm:py-4 sm:pl-0">
            {actions}
          </div>
        )}
      </div>
      {footer && <div className="border-t border-border px-4 py-3 text-sm">{footer}</div>}
    </div>
  );
};
