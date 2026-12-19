export type CursorPage = { nextCursor: string | null };

export const getNextCursorPageParam = (lastPage: CursorPage | null | undefined) =>
  lastPage?.nextCursor ?? undefined;
