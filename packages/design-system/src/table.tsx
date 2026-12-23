import type { ReactNode } from "react";

import { cn } from "./cn";
import { Skeleton } from "./skeleton";
import { useMediaQuery } from "./use-media-query";

const LOADING_ROW_COUNT = 5;
const BELOW_SM_MEDIA_QUERY = "(max-width: 639.98px)";
const DEFAULT_EMPTY_MESSAGE = "Nothing to show.";
const CARD_CLASSES = "rounded-xl border border-border p-4 text-sm";

export type TableColumn<Row> = {
  readonly key: string;
  readonly header: ReactNode;
  readonly render: (row: Row) => ReactNode;
  readonly align?: "left" | "right";
  readonly cardRole?: "title" | "actions";
};

type TableProps<Row> = {
  readonly columns: TableColumn<Row>[];
  readonly rows: Row[];
  readonly rowKey: (row: Row) => string;
  readonly rowClassName?: (row: Row) => string | undefined;
  readonly onRowClick?: (row: Row) => void;
  readonly caption?: string;
  readonly footer?: ReactNode;
  readonly emptyState?: ReactNode;
  readonly isLoading?: boolean;
  readonly loadingRowCount?: number;
  readonly className?: string;
  readonly stackOnMobile?: boolean;
};

const alignClass = (align: TableColumn<unknown>["align"]) =>
  align === "right" ? "text-right" : "text-left";

const splitCardColumns = <Row,>(columns: TableColumn<Row>[]) => {
  const titleColumn = columns.find((column) => column.cardRole === "title") ?? columns[0];
  const actionColumns = columns.filter((column) => column.cardRole === "actions");
  const detailColumns = columns.filter(
    (column) => column !== titleColumn && !actionColumns.includes(column),
  );
  return { titleColumn, actionColumns, detailColumns };
};

const CardList = <Row,>({
  columns,
  rows,
  rowKey,
  rowClassName,
  onRowClick,
  caption,
  footer,
  emptyState,
  isLoading = false,
  loadingRowCount = LOADING_ROW_COUNT,
  className,
}: TableProps<Row>) => {
  const { titleColumn, actionColumns, detailColumns } = splitCardColumns(columns);

  if (!isLoading && rows.length === 0) {
    return (
      <div className={cn(CARD_CLASSES, "text-center text-muted-foreground", className)}>
        {emptyState ?? DEFAULT_EMPTY_MESSAGE}
      </div>
    );
  }

  return (
    <div className={cn("space-y-3", className)}>
      <ul aria-label={caption} aria-busy={isLoading} className="space-y-3">
        {isLoading
          ? Array.from({ length: loadingRowCount }, (_unused, rowIndex) => (
              <li key={rowIndex} className={cn(CARD_CLASSES, "space-y-3")} aria-hidden>
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-1/2" />
              </li>
            ))
          : rows.map((row) => (
              <li
                key={rowKey(row)}
                onClick={onRowClick && (() => onRowClick(row))}
                className={cn(
                  CARD_CLASSES,
                  "min-w-0 break-words",
                  onRowClick && "cursor-pointer transition-colors hover:bg-muted/40",
                  rowClassName?.(row),
                )}
              >
                {titleColumn && <div className="min-w-0">{titleColumn.render(row)}</div>}
                {detailColumns.length > 0 && (
                  <dl className="mt-3 space-y-2">
                    {detailColumns.map((column) => (
                      <div key={column.key} className="flex items-start justify-between gap-3">
                        <dt className="shrink-0 font-semibold text-muted-foreground">
                          {column.header}
                        </dt>
                        <dd className="flex min-w-0 justify-end text-right">
                          {column.render(row)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
                {actionColumns.map((column) => (
                  <div key={column.key} className="mt-3 flex flex-wrap justify-end gap-2">
                    {column.render(row)}
                  </div>
                ))}
              </li>
            ))}
      </ul>
      {footer && !isLoading && (
        <table className="w-full rounded-xl bg-muted/30 text-sm font-medium text-foreground">
          <tfoot>{footer}</tfoot>
        </table>
      )}
    </div>
  );
};

const DataTable = <Row,>({
  columns,
  rows,
  rowKey,
  rowClassName,
  onRowClick,
  caption,
  footer,
  emptyState,
  isLoading = false,
  loadingRowCount = LOADING_ROW_COUNT,
  className,
}: TableProps<Row>) => (
  <div className={cn("overflow-x-auto rounded-xl border border-border", className)}>
    <table className="w-full text-sm">
      {caption && <caption className="sr-only">{caption}</caption>}
      <thead className="bg-muted/50">
        <tr>
          {columns.map((column) => (
            <th
              key={column.key}
              scope="col"
              className={cn(
                "px-4 py-2.5 font-semibold text-muted-foreground",
                alignClass(column.align),
              )}
            >
              {column.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {isLoading ? (
          Array.from({ length: loadingRowCount }, (_unused, rowIndex) => (
            <tr key={rowIndex} className="border-t border-border" aria-hidden>
              {columns.map((column) => (
                <td key={column.key} className="px-4 py-2.5">
                  <Skeleton
                    className={cn("h-5 w-full max-w-24", column.align === "right" && "ml-auto")}
                  />
                </td>
              ))}
            </tr>
          ))
        ) : rows.length === 0 ? (
          <tr>
            <td colSpan={columns.length} className="px-4 py-10 text-center text-muted-foreground">
              {emptyState ?? DEFAULT_EMPTY_MESSAGE}
            </td>
          </tr>
        ) : (
          rows.map((row) => (
            <tr
              key={rowKey(row)}
              onClick={onRowClick && (() => onRowClick(row))}
              className={cn(
                "border-t border-border",
                onRowClick && "cursor-pointer transition-colors hover:bg-muted/40",
                rowClassName?.(row),
              )}
            >
              {columns.map((column) => (
                <td key={column.key} className={cn("px-4 py-2.5", alignClass(column.align))}>
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))
        )}
      </tbody>
      {footer && !isLoading && rows.length > 0 && (
        <tfoot className="border-t border-border bg-muted/30 font-medium text-foreground">
          {footer}
        </tfoot>
      )}
    </table>
  </div>
);

export const Table = <Row,>({ stackOnMobile = false, ...tableProps }: TableProps<Row>) => {
  const isBelowSm = useMediaQuery(BELOW_SM_MEDIA_QUERY);

  return stackOnMobile && isBelowSm ? <CardList {...tableProps} /> : <DataTable {...tableProps} />;
};
