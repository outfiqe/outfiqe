import { MAX_FILTER_COUNT } from "./recordList.constants";
import type { RecordNoun } from "./recordList.types";

const SINGLE_RECORD = 1;

export const describeRecordCount = (
  loadedCount: number,
  hasMoreRecords: boolean,
  { singular, plural }: RecordNoun,
): string => {
  const noun = loadedCount === SINGLE_RECORD ? singular : plural;
  const countWithNoun = `${loadedCount.toLocaleString()} ${noun}`;
  return hasMoreRecords ? `Showing the first ${countWithNoun}` : countWithNoun;
};

export const formatFilterCount = (count: number): string =>
  count > MAX_FILTER_COUNT ? `${MAX_FILTER_COUNT}+` : `${count}`;
