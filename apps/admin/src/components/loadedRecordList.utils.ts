const NO_RECORDS = 0;
const ONE_RECORD = 1;

export const matchesSearch = (searchableTexts: (string | null)[], searchTerm: string): boolean => {
  const normalizedTerm = searchTerm.toLowerCase();
  return searchableTexts.some((text) => (text ?? "").toLowerCase().includes(normalizedTerm));
};

export const countRecordsByStatus = <TRecord, TStatus extends string>(
  records: TRecord[],
  statusOf?: (record: TRecord) => TStatus,
): Map<TStatus, number> => {
  const statusCounts = new Map<TStatus, number>();
  if (!statusOf) return statusCounts;
  for (const record of records) {
    const status = statusOf(record);
    statusCounts.set(status, (statusCounts.get(status) ?? NO_RECORDS) + ONE_RECORD);
  }
  return statusCounts;
};
