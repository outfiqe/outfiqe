import { useBrandSeatUsage } from "../hooks/useBrandSeatUsage";

export const BrandSeatUsage = () => {
  const { data: seatUsage } = useBrandSeatUsage();
  if (!seatUsage) return null;

  const { used, limit } = seatUsage;
  const isFull = limit !== null && used >= limit;
  const summary =
    limit === null ? `${used} seats in use, no limit` : `${used} of ${limit} seats in use`;

  return (
    <div className="rounded-xl border border-border bg-card p-4" data-testid="brand-seat-usage">
      <p className="text-sm font-semibold text-foreground">{summary}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        You take one seat, and each staff member and pending invite takes one more.
        {isFull && " Remove someone or revoke an invite to free a seat."}
      </p>
    </div>
  );
};
