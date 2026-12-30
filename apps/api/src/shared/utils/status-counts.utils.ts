export type StatusCountRow<TStatus extends string> = {
  status: TStatus;
  _count: { _all: number };
};

export const toStatusCounts = <TStatus extends string>(
  noneByStatus: Readonly<Record<TStatus, number>>,
  groupedRows: readonly StatusCountRow<TStatus>[],
): Record<TStatus, number> => {
  const countsByStatus: Record<TStatus, number> = { ...noneByStatus };
  for (const { status, _count } of groupedRows) countsByStatus[status] = _count._all;
  return countsByStatus;
};
