import type { ShelfNotice as ShelfNoticeContent } from "../constants/scanOutcomes";

type ShelfNoticeProps = { notice: ShelfNoticeContent | null };

export const ShelfNotice = ({ notice }: ShelfNoticeProps) => (
  <div role="status">
    {notice && (
      <div className="rounded-xl border-2 border-primary bg-primary/10 p-4">
        <p className="text-sm font-medium text-muted-foreground">{notice.brandName}</p>
        {notice.spotNumber !== null && (
          <p aria-hidden className="font-display text-6xl font-bold text-foreground">
            {notice.spotNumber}
          </p>
        )}
        <p className="mt-1 text-xl font-bold text-foreground">{notice.instruction}</p>
      </div>
    )}
  </div>
);
